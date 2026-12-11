import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
export const metadata: Metadata = { title: 'ROVER // Control', description: 'Mobile robot remote control station', applicationName: 'ROVER Control', appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'ROVER' }, manifest: '/manifest.webmanifest' };
export const viewport: Viewport = { themeColor: '#080d15', width: 'device-width', initialScale: 1, maximumScale: 1, userScalable: false };
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
