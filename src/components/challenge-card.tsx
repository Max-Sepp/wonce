"use client";

import { useActionState, useRef, useState } from "react";
import { submitChallenge, type FormState } from "@/app/actions";
import { compressImage } from "@/lib/compress-image";
import { Confetti } from "./live";

type Challenge = {
  id: number;
  title: string;
  description: string;
  points: number;
  completedImage: string | null;
};

export function ChallengeCard({
  challenge,
  celebrate,
  isNew,
}: {
  challenge: Challenge;
  /** Set (to a changing key) when this challenge just got completed, to play the celebration. */
  celebrate?: number;
  /** Just added by an admin. */
  isNew?: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitChallenge, undefined);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const done = !!challenge.completedImage;

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    setLocalError(null);
    setCompressing(true);
    try {
      const small = await compressImage(picked);
      setFile(small);
      setPreview((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(small);
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Couldn't process that image.");
    } finally {
      setCompressing(false);
    }
  }

  function submit(fd: FormData) {
    if (!file) return;
    fd.set("image", file);
    action(fd);
  }

  return (
    <article
      key={celebrate ?? "card"}
      className={`card relative flex flex-col ${done ? "border-good/50" : ""} ${
        celebrate ? "anim-complete" : isNew ? "anim-feed-in" : ""
      }`}
    >
      {done ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={challenge.completedImage!}
          alt=""
          className={`aspect-video w-full rounded-t-[inherit] object-cover ${celebrate ? "anim-photo-spin" : ""}`}
        />
      ) : preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="Preview" className="aspect-video w-full rounded-t-[inherit] object-cover" />
      ) : null}
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-semibold leading-snug">{challenge.title}</h2>
          <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-bold text-accent">
            {challenge.points} pts
          </span>
        </div>
        {challenge.description && <p className="text-sm text-muted whitespace-pre-line">{challenge.description}</p>}

        <div className="mt-auto">
          {done ? (
            <p className={`text-sm font-medium text-good ${celebrate ? "anim-pop origin-left" : ""}`}>✓ Completed</p>
          ) : (
            <form action={submit} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="challengeId" value={challenge.id} />
              <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={onPick} />
              <button
                type="button"
                className="btn-ghost"
                disabled={compressing || pending}
                onClick={() => inputRef.current?.click()}
              >
                {compressing ? "Compressing…" : file ? "Change photo" : "Choose photo"}
              </button>
              {file && (
                <button className="btn" disabled={pending || compressing}>
                  {pending ? "Uploading…" : "Submit"}
                </button>
              )}
              {file && <span className="text-xs text-muted">{(file.size / 1024).toFixed(1)} KB</span>}
            </form>
          )}
          {(localError || state?.error) && (
            <p className="mt-2 text-sm text-danger">{localError || state?.error}</p>
          )}
        </div>
      </div>
      {isNew && (
        <span className="anim-pop absolute -right-2 -top-2 rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-accent-fg shadow">
          New!
        </span>
      )}
      {celebrate && <Confetti seed={celebrate * 31 + challenge.id} count={12} />}
    </article>
  );
}
