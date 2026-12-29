// Sound, vibration and a system notification for a new delivery offer.
// Every part is best effort: browsers block or omit them in various setups
// (system notifications need HTTPS or localhost).

let audioContext = null

// Call from a click or tap.
export function unlockOfferAlerts() {
  const AudioContextClass = window.AudioContext ?? window.webkitAudioContext
  if (AudioContextClass) {
    audioContext ??= new AudioContextClass()
    audioContext.resume()
  }
  if (window.Notification?.permission === 'default') window.Notification.requestPermission()
}

function beep() {
  if (audioContext?.state !== 'running') return
  for (const delay of [0, 0.25, 0.5]) {
    const oscillator = audioContext.createOscillator()
    const gain = audioContext.createGain()
    oscillator.frequency.value = 880
    gain.gain.value = 0.2
    oscillator.connect(gain).connect(audioContext.destination)
    oscillator.start(audioContext.currentTime + delay)
    oscillator.stop(audioContext.currentTime + delay + 0.15)
  }
}

export function alertNewOffer(restaurantName) {
  beep()
  navigator.vibrate?.([200, 100, 200])
  if (document.hidden && window.Notification?.permission === 'granted') {
    try {
      new window.Notification('New delivery offer', {
        body: restaurantName ? `Pickup from ${restaurantName}` : 'Open the app to respond.',
        tag: 'delivery-offer',
        renotify: true,
      })
    } catch {
      // Mobile Chrome only allows notifications through a service worker.
    }
  }
}
