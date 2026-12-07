export const metadata = {
  title: 'Oasis Volleyball Club',
  description: 'Sign up for volleyball social games in Abu Dhabi',
}

export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#f2f2f7' }

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
