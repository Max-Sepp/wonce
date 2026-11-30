import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { getTeam } from "@/lib/session";
import { LeaveTeamButton } from "@/components/leave-team";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Challenge Hunt",
  description: "Form a team, complete challenges, climb the leaderboard.",
};

async function TeamBadge() {
  const team = await getTeam();
  if (!team) return <Link href="/join" className="btn-ghost">Join a team</Link>;
  return (
    <div className="flex items-center gap-2">
      <span className="max-w-[10rem] truncate text-sm font-medium" title={team.name}>{team.name}</span>
      <LeaveTeamButton />
    </div>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="sticky top-0 z-10 border-b border-border bg-background/85 backdrop-blur">
          <nav className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3">
            <Link href="/" className="font-bold tracking-tight">
              <span className="text-accent">●</span> Challenge Hunt
            </Link>
            <Link href="/" className="text-sm text-muted hover:text-foreground">Challenges</Link>
            <Link href="/leaderboard" className="text-sm text-muted hover:text-foreground">Leaderboard</Link>
            <div className="ml-auto">
              <Suspense fallback={null}>
                <TeamBadge />
              </Suspense>
            </div>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
