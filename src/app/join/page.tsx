import { TeamForms } from "@/components/team-forms";

export default function JoinPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-1 text-2xl font-bold tracking-tight">Get your team in</h1>
      <p className="mb-6 text-sm text-muted">
        Create a team and share the passphrase with your teammates so they can join from their own phones.
      </p>
      <TeamForms />
    </div>
  );
}
