/**
 * Screen Wake Lock manager for keeping iPhone screen awake while playing guitar.
 * Automatically re-acquires when returning from background tab/app.
 */
export class WakeLockManager {
  constructor(onStatusChange) {
    this.sentinel = null;
    this.wanted = false;
    this.onStatusChange = onStatusChange || (() => {});
    this.supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.wanted && !this.sentinel) {
        this._acquire();
      }
    });
  }

  async enable() {
    this.wanted = true;
    return this._acquire();
  }

  async disable() {
    this.wanted = false;
    if (this.sentinel) {
      try {
        await this.sentinel.release();
      } catch {
        // ignore
      }
      this.sentinel = null;
    }
    this.onStatusChange({ active: false, supported: this.supported });
  }

  async toggle() {
    if (this.wanted && this.sentinel) {
      await this.disable();
      return false;
    }
    return this.enable();
  }

  async _acquire() {
    if (!this.supported) {
      this.onStatusChange({ active: false, supported: false });
      return false;
    }
    try {
      this.sentinel = await navigator.wakeLock.request('screen');
      this.sentinel.addEventListener('release', () => {
        this.sentinel = null;
        this.onStatusChange({ active: false, supported: true });
      });
      this.onStatusChange({ active: true, supported: true });
      return true;
    } catch {
      this.sentinel = null;
      this.onStatusChange({ active: false, supported: true });
      return false;
    }
  }
}
