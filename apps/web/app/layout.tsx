import type { Metadata } from 'next'
import { Noto_Sans, Outfit } from 'next/font/google'
import './globals.css'
import { Providers } from '@/components/providers'
import { ThemeProvider } from '@/components/providers/ThemeProvider'
import { Toaster } from '@/components/ui/toaster'

const notoSans = Noto_Sans({ 
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-noto-sans',
  weight: ['400', '500', '600', '700'],
})

const outfit = Outfit({ 
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-outfit',
  weight: ['700'], // We mostly need bold for the logo
})

export const metadata: Metadata = {
  title: 'Revnitic Light - Sales Intelligence Platform',
  description: 'Multi-channel sales intelligence and analytics',
  icons: {
    icon: '/logo.svg',
    shortcut: '/logo.svg',
    apple: '/logo.svg',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning className="dark">
      <body className={`${notoSans.variable} ${outfit.variable} font-sans bg-background text-foreground transition-colors`} suppressHydrationWarning>
        <ThemeProvider>
          <Providers>{children}</Providers>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  )
}

