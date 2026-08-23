import { Menu, Tray, nativeImage, app, BrowserWindow } from 'electron'
import { join } from 'path'
import { createSettingsWindow, showFloatingWindow, hideFloatingWindow } from './windows'

let tray: Tray | null = null

export function createTray(): Tray {
  if (tray) return tray

  const icon = loadTrayIcon()
  tray = new Tray(icon)
  tray.setToolTip('Shuddho — Your words, refined.')

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Open Shuddho',
      click: () => showFloatingWindow()
    },
    {
      label: 'Settings',
      click: () => createSettingsWindow()
    },
    { type: 'separator' },
    {
      label: 'Hide panel',
      click: () => hideFloatingWindow()
    },
    { type: 'separator' },
    {
      label: 'Quit Shuddho',
      click: () => {
        ;(app as Electron.App & { isQuitting?: boolean }).isQuitting = true
        BrowserWindow.getAllWindows().forEach((w) => w.destroy())
        app.quit()
      }
    }
  ])

  tray.setContextMenu(contextMenu)
  tray.on('click', () => showFloatingWindow())
  tray.on('double-click', () => showFloatingWindow())

  return tray
}

function loadTrayIcon(): Electron.NativeImage {
  const candidates = [
    join(__dirname, '../../resources/icon-16.png'),
    join(__dirname, '../../resources/icon.png'),
    join(process.cwd(), 'resources/icon-16.png'),
    join(process.cwd(), 'resources/icon.png')
  ]

  for (const path of candidates) {
    const image = nativeImage.createFromPath(path)
    if (!image.isEmpty()) {
      return image.resize({ width: 16, height: 16 })
    }
  }

  const fallback = nativeImage.createFromDataURL(
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAPElEQVQ4T2NkYGD4z0AYsICaGRgY/qOhUQsYGRj+U2wAQf/gDWBqYGBg+I9uAFbX4DMAqz50A0Zj0mhMGo1JozFpAABlOBEh2pGqKQAAAABJRU5ErkJggg=='
  )
  return fallback.isEmpty() ? nativeImage.createEmpty() : fallback
}
