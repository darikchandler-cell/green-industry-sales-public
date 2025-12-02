import type { Metadata } from 'next'
import './globals.css'
import { Providers } from '@/components/providers'
import { ThemeProvider } from '@/components/providers/ThemeProvider'

export const metadata: Metadata = {
  title: 'Revnitic Light - Sales Intelligence Platform',
  description: 'Multi-channel sales intelligence and analytics',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning className="dark">
      <body className="bg-background text-foreground transition-colors">
        <ThemeProvider>
          <Providers>{children}</Providers>
        </ThemeProvider>
      </body>
    </html>
  )
}

