import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { GameButton } from './GameButton';
import { ModalDialog } from './ModalDialog';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <GameButton
        variant="secondary"
        onClick={() => {
          void install();
        }}
        data-testid="pwa-install-btn"
      >
        <Download className="w-4 h-4 text-sky-300" />
        <span>Install Offline App</span>
      </GameButton>
    );
  }

  if (isIOS) {
    return (
      <>
        <GameButton
          variant="secondary"
          onClick={() => setShowIOSGuide(true)}
          data-testid="pwa-ios-install-btn"
        >
          <Download className="w-4 h-4 text-sky-300" />
          <span>Install on iOS</span>
        </GameButton>

        <ModalDialog
          open={showIOSGuide}
          title="Install for Offline Play"
          subtitle="iPhone & iPad Safari"
          onClose={() => setShowIOSGuide(false)}
        >
          <div className="space-y-4">
            <p className="text-sm text-slate-300 leading-relaxed">
              1. Tap the <strong>Share</strong> icon in Safari’s toolbar.
              <br />
              2. Scroll down and select <strong>Add to Home Screen</strong>.
            </p>
            <GameButton variant="primary" fullWidth onClick={() => setShowIOSGuide(false)}>
              Got It
            </GameButton>
          </div>
        </ModalDialog>
      </>
    );
  }

  return null;
};
