import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { AccountProvider } from './features/auth/account';
import { AccountGate } from './features/auth/AccountGate';
import { DesktopAvatar } from './features/pets/DesktopAvatar';
import { DesktopGuest } from './features/pets/DesktopGuest';
import { ChatProvider } from './features/chat/chat';
import { SocialProvider } from './features/social/social';
import './styles.css';

const rootElement = document.getElementById('root');

if (!rootElement) throw new Error('Renderer root element is missing.');

// The desktop avatar window loads this same bundle with #avatar; a friend's companion standing beside it, with #guest.
const isAvatarWindow = window.location.hash === '#avatar';
const isGuestWindow = window.location.hash === '#guest';
if (isAvatarWindow || isGuestWindow) document.documentElement.classList.add('avatar-mode');

createRoot(rootElement).render(
  <React.StrictMode>
    {isAvatarWindow ? (
      <DesktopAvatar />
    ) : isGuestWindow ? (
      <DesktopGuest />
    ) : (
      <AccountProvider>
        <AccountGate>
          <SocialProvider>
            <ChatProvider>
              <App />
            </ChatProvider>
          </SocialProvider>
        </AccountGate>
      </AccountProvider>
    )}
  </React.StrictMode>,
);
