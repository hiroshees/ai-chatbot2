import type { Metadata } from 'next';
import './globals.css';
import { WORLD_TITLE } from '@/lib/game/world';

export const metadata: Metadata = {
  title: WORLD_TITLE,
  description: 'Gemini がゲームマスターを務める、王道 JRPG 風の短編テキストアドベンチャー',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="ja" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
