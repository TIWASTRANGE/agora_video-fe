import React, { useState, useEffect, useRef } from 'react';
import AgoraRTC from 'agora-rtc-sdk-ng';
import type {
  IAgoraRTCClient,
  ICameraVideoTrack,
  IMicrophoneAudioTrack,
  IAgoraRTCRemoteUser,
} from 'agora-rtc-sdk-ng';

interface RemoteUser {
  uid: string | number;
  videoTrack?: any;
  audioTrack?: any;
}

const App: React.FC = () => {
  const [channel, setChannel] = useState('');
  const [username, setUsername] = useState('');
  const [isJoined, setIsJoined] = useState(false);
  const [localUid, setLocalUid] = useState<string | number | null>(null);
  const [remoteUsers, setRemoteUsers] = useState<Map<string | number, RemoteUser>>(new Map());
  const [isLoading, setIsLoading] = useState(false);

  const clientRef = useRef<IAgoraRTCClient | null>(null);
  const localVideoTrackRef = useRef<ICameraVideoTrack | null>(null);
  const localAudioTrackRef = useRef<IMicrophoneAudioTrack | null>(null);
  const localVideoRef = useRef<HTMLDivElement>(null);

  // Replace with your backend URL
  const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';

  useEffect(() => {
    return () => {
      handleLeave();
    };
  }, []);

  const handleJoin = async () => {
    if (!channel || !username) {
      alert('Please enter Channel Name and Username');
      return;
    }

    setIsLoading(true);

    try {
      // Get token from backend
      const response = await fetch(`${BACKEND_URL}/api/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          channelName: channel,
          uid: 0, // 0 means server will assign a random UID
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to get token from server');
      }

      const data = await response.json();
      const { token, appId, uid } = data;

      const client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
      clientRef.current = client;

      client.on('user-published', async (user: IAgoraRTCRemoteUser, mediaType: 'audio' | 'video') => {
        await client.subscribe(user, mediaType);
        
        setRemoteUsers(prev => {
          const newMap = new Map(prev);
          const existingUser = newMap.get(user.uid) || { uid: user.uid };
          
          if (mediaType === 'video') {
            existingUser.videoTrack = user.videoTrack;
          } else if (mediaType === 'audio') {
            existingUser.audioTrack = user.audioTrack;
            user.audioTrack?.play();
          }
          
          newMap.set(user.uid, existingUser);
          return newMap;
        });

        if (mediaType === 'video') {
          setTimeout(() => {
            const remoteContainer = document.getElementById(`remote-${user.uid}`);
            if (remoteContainer && user.videoTrack) {
              user.videoTrack.play(remoteContainer);
            }
          }, 100);
        }
      });

      client.on('user-unpublished', (user: IAgoraRTCRemoteUser, mediaType: 'audio' | 'video') => {
        setRemoteUsers(prev => {
          const newMap = new Map(prev);
          const existingUser = newMap.get(user.uid);
          
          if (existingUser) {
            if (mediaType === 'video') {
              existingUser.videoTrack = undefined;
            } else if (mediaType === 'audio') {
              existingUser.audioTrack = undefined;
            }
            
            if (!existingUser.videoTrack && !existingUser.audioTrack) {
              newMap.delete(user.uid);
            } else {
              newMap.set(user.uid, existingUser);
            }
          }
          
          return newMap;
        });
      });

      client.on('user-left', (user: IAgoraRTCRemoteUser) => {
        setRemoteUsers(prev => {
          const newMap = new Map(prev);
          newMap.delete(user.uid);
          return newMap;
        });
      });

      const joinedUid = await client.join(appId, channel, token, uid);
      setLocalUid(joinedUid);

      const videoTrack = await AgoraRTC.createCameraVideoTrack();
      const audioTrack = await AgoraRTC.createMicrophoneAudioTrack();

      localVideoTrackRef.current = videoTrack;
      localAudioTrackRef.current = audioTrack;

      if (localVideoRef.current) {
        videoTrack.play(localVideoRef.current);
      }

      await client.publish([videoTrack, audioTrack]);

      setIsJoined(true);
    } catch (error) {
      console.error('Error joining channel:', error);
      alert(`Failed to join: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLeave = async () => {
    try {
      if (localVideoTrackRef.current) {
        localVideoTrackRef.current.stop();
        localVideoTrackRef.current.close();
        localVideoTrackRef.current = null;
      }

      if (localAudioTrackRef.current) {
        localAudioTrackRef.current.stop();
        localAudioTrackRef.current.close();
        localAudioTrackRef.current = null;
      }

      if (clientRef.current) {
        await clientRef.current.leave();
        clientRef.current = null;
      }

      setRemoteUsers(new Map());
      setIsJoined(false);
      setLocalUid(null);
    } catch (error) {
      console.error('Error leaving channel:', error);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-900 via-purple-900 to-indigo-900 p-8">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-4xl font-bold text-white mb-8 text-center">
          Agora Video Call
        </h1>

        <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-6 mb-8 shadow-2xl">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <input
              type="text"
              placeholder="Your Name"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={isJoined}
              className="px-4 py-3 rounded-lg bg-white/20 text-white placeholder-white/60 border border-white/30 focus:outline-none focus:ring-2 focus:ring-blue-400 disabled:opacity-50"
            />
            <input
              type="text"
              placeholder="Channel Name"
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              disabled={isJoined}
              className="px-4 py-3 rounded-lg bg-white/20 text-white placeholder-white/60 border border-white/30 focus:outline-none focus:ring-2 focus:ring-blue-400 disabled:opacity-50"
            />
          </div>

          <div className="flex gap-4">
            <button
              onClick={handleJoin}
              disabled={isJoined || isLoading}
              className="flex-1 px-6 py-3 bg-green-500 hover:bg-green-600 disabled:bg-gray-500 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-colors shadow-lg"
            >
              {isLoading ? 'Joining...' : 'Join Call'}
            </button>
            <button
              onClick={handleLeave}
              disabled={!isJoined}
              className="flex-1 px-6 py-3 bg-red-500 hover:bg-red-600 disabled:bg-gray-500 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-colors shadow-lg"
            >
              Leave Call
            </button>
          </div>

          {localUid && (
            <div className="mt-4 text-white text-center">
              <span className="bg-white/20 px-4 py-2 rounded-full">
                {username} (ID: {localUid})
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-6 shadow-2xl">
            <h2 className="text-2xl font-semibold text-white mb-4">Local Video</h2>
            <div
              ref={localVideoRef}
              className="w-full aspect-video bg-gray-900 rounded-lg overflow-hidden"
            >
              {!isJoined && (
                <div className="w-full h-full flex items-center justify-center text-white/60">
                  Not Connected
                </div>
              )}
            </div>
          </div>

          <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-6 shadow-2xl">
            <h2 className="text-2xl font-semibold text-white mb-4">
              Remote Participants ({remoteUsers.size})
            </h2>
            <div className="grid grid-cols-1 gap-4 max-h-[600px] overflow-y-auto">
              {Array.from(remoteUsers.values()).map((user) => (
                <div key={user.uid} className="bg-white/5 rounded-lg p-4">
                  <div className="text-white text-sm mb-2">User: {user.uid}</div>
                  <div
                    id={`remote-${user.uid}`}
                    className="w-full aspect-video bg-gray-900 rounded-lg overflow-hidden"
                  />
                </div>
              ))}
              {remoteUsers.size === 0 && (
                <div className="text-white/60 text-center py-8">
                  No remote participants yet
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;