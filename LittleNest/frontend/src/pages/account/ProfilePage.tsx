import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Baby, Bot, Cake, Check, Heart, Package, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { paths } from "@/app/paths";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { Field } from "@/components/dashboard/Form";
import { Button } from "@/components/ui/Button";
import { Badge, Card, ErrorState, Skeleton } from "@/components/ui/Primitives";
import { useAuth } from "@/context/AuthContext";
import { useFamily } from "@/context/FamilyContext";
import { useShortlist } from "@/context/ShortlistContext";
import { useUI } from "@/context/UIContext";
import { errorMessage, isApiError, profileApi } from "@/services/api";
import type { ChildGender, ChildProfile } from "@/types";
import { ageInMonths, formatAge } from "@/utils/ai";
import { cn } from "@/utils/cn";
import { formatDate } from "@/utils/format";
import { isPhone } from "@/utils/sanitize";

const AVATAR = ["bg-blush text-blush-ink", "bg-sky text-sky-ink", "bg-butter text-butter-ink", "bg-sand text-sand-ink", "bg-brand-mist text-brand-ink"];
const today = () => new Date().toISOString().slice(0, 10);

function AccountCard() {
  const { user, updateUser } = useAuth();
  const { notify } = useUI();
  const [name, setName] = useState(user!.name);
  const [phone, setPhone] = useState(user!.phone ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = name.trim() !== user!.name || phone.trim() !== (user!.phone ?? "");

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Please enter your name.");
    if (/[<>]/.test(name)) return setError("Please use letters, not symbols like < or >.");
    if (!isPhone(phone.trim())) return setError("Enter a valid phone number.");
    setBusy(true);
    setError(null);
    try {
      updateUser(await profileApi.update({ name, phone }));
      notify("Profile saved");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card data-dash-card>
      <form onSubmit={save} noValidate className="flex flex-col gap-4">
        <h2 className="text-2xl">Account</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Full name" error={error ?? undefined}>
            {(id, d) => <input id={id} aria-describedby={d} className="ln-input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={60} />}
          </Field>
          <Field label="Email" hint="Contact support to change your email.">
            {(id, d) => <input id={id} aria-describedby={d} className="ln-input bg-cream text-ink-soft" value={user!.email} readOnly />}
          </Field>
          <Field label="Phone">
            {(id, d) => <input id={id} aria-describedby={d} className="ln-input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" maxLength={24} placeholder="+20…" />}
          </Field>
        </div>
        <Button type="submit" className="self-start" icon={<Save className="size-4" />} loading={busy} disabled={!dirty}>
          Save changes
        </Button>
      </form>
    </Card>
  );
}

interface ChildForm {
  name: string;
  dob: string;
  gender: ChildGender | "";
  interests: string;
}
const EMPTY: ChildForm = { name: "", dob: "", gender: "", interests: "" };

function ChildEditor({ editing, onDone }: { editing: ChildProfile | null; onDone: () => void }) {
  const { addChild, updateChild } = useFamily();
  const { notify } = useUI();
  const [f, setF] = useState<ChildForm>(editing ? { name: editing.name, dob: editing.dob, gender: editing.gender ?? "", interests: editing.interests.join(", ") } : EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const fe: Record<string, string> = {};
    if (!f.name.trim()) fe.name = "Please enter a name.";
    else if (/[<>]/.test(f.name)) fe.name = "Please use letters, not symbols like < or >.";
    if (!f.dob) fe.dob = "Please choose a date of birth.";
    else if (f.dob > today()) fe.dob = "Date of birth can't be in the future.";
    if (!f.gender) fe.gender = "Please choose girl or boy.";
    setErrors(fe);
    if (Object.keys(fe).length) return;
    setBusy(true);
    const input = { name: f.name, dob: f.dob, gender: f.gender || undefined, interests: f.interests.split(/[,،]/).map((s) => s.trim()).filter(Boolean) };
    try {
      if (editing) await updateChild(editing.id, input);
      else await addChild(input);
      notify(editing ? `${input.name.trim()}'s profile updated` : `${input.name.trim()} added`);
      onDone();
    } catch (err) {
      if (isApiError(err) && err.fieldErrors) setErrors(Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [k, v[0]])));
      else setErrors({ form: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.form
      onSubmit={submit}
      noValidate
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="overflow-hidden"
      aria-label={editing ? `Edit ${editing.name}` : "Add a child"}
    >
      <div className="mt-4 flex flex-col gap-4 rounded-3xl bg-cream p-4 sm:p-5">
        <p className="font-display text-xl">{editing ? `Edit ${editing.name}` : "Add a child"}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Child's name" error={errors.name}>
            {(id, d) => <input id={id} aria-describedby={d} aria-invalid={Boolean(errors.name)} className="ln-input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={40} />}
          </Field>
          <Field label="Girl or boy" error={errors.gender}>
            {(id, d) => (
              <select id={id} aria-describedby={d} aria-invalid={Boolean(errors.gender)} className="ln-select" value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value as ChildGender | "" })}>
                <option value="">Choose…</option>
                <option value="Female">Girl</option>
                <option value="Male">Boy</option>
              </select>
            )}
          </Field>
          <Field label="Date of birth" error={errors.dob}>
            {(id, d) => <input id={id} aria-describedby={d} aria-invalid={Boolean(errors.dob)} className="ln-input" type="date" max={today()} value={f.dob} onChange={(e) => setF({ ...f, dob: e.target.value })} />}
          </Field>
          <Field label="Interests" hint="Separate with commas: puzzles, music, trains" className="sm:col-span-2">
            {(id, d) => <input id={id} aria-describedby={d} className="ln-input" value={f.interests} onChange={(e) => setF({ ...f, interests: e.target.value })} maxLength={200} placeholder="puzzles, music, trains" />}
          </Field>
        </div>
        {errors.form && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {errors.form}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={busy} icon={editing ? <Save className="size-4" /> : <Plus className="size-4" />}>
            {editing ? "Save child" : "Add child"}
          </Button>
          <Button variant="ghost" onClick={onDone} icon={<X className="size-4" />}>
            Cancel
          </Button>
        </div>
      </div>
    </motion.form>
  );
}

function ChildrenCard() {
  const { children, selectedChild, selectChild, removeChild, isLoading, error, reload } = useFamily();
  const { notify } = useUI();
  const [editor, setEditor] = useState<"new" | ChildProfile | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  return (
    <Card data-dash-card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl">My children</h2>
          <p className="text-sm text-ink-soft">The selected child is used for age guidance, AI picks and comparisons.</p>
        </div>
        {editor === null && (
          <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setEditor("new")}>
            Add a child
          </Button>
        )}
      </div>

      {error ? (
        <div className="mt-4">
          <ErrorState message={error} onRetry={reload} />
        </div>
      ) : isLoading ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : children.length === 0 && editor === null ? (
        <div className="mt-4 flex flex-col items-center gap-2 rounded-3xl border border-dashed border-line px-6 py-10 text-center">
          <Baby className="size-8 text-brand" aria-hidden />
          <p className="font-semibold">No children yet</p>
          <p className="max-w-xs text-sm text-ink-soft">Add your child's birthday and interests to get age-safe suggestions.</p>
        </div>
      ) : (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2" data-testid="children-list">
          <AnimatePresence initial={false}>
            {children.map((c, i) => {
              const active = selectedChild?.id === c.id;
              return (
                <motion.li
                  key={c.id}
                  layout
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ type: "spring", stiffness: 320, damping: 28 }}
                  className={cn("flex flex-col gap-3 rounded-3xl border-2 p-4 transition-colors", active ? "border-brand bg-brand-mist/50" : "border-line")}
                  data-testid="child-card"
                >
                  <div className="flex items-start gap-3">
                    <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-full font-display text-xl", AVATAR[i % AVATAR.length])} aria-hidden>
                      {c.name.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 font-bold">
                        {c.name}
                        {active && <Badge tone="brand" icon={<Check className="size-3" aria-hidden />}>Selected</Badge>}
                      </p>
                      <p className="flex items-center gap-1.5 text-sm text-ink-soft">
                        <Cake className="size-3.5" aria-hidden /> {formatAge(ageInMonths(c.dob))} · born {formatDate(c.dob)}
                      </p>
                    </div>
                  </div>
                  {c.interests.length > 0 && (
                    <ul className="flex flex-wrap gap-1.5" aria-label={`${c.name}'s interests`}>
                      {c.interests.map((t) => (
                        <li key={t} className="rounded-full bg-paper px-2.5 py-1 text-xs font-semibold text-ink-soft ring-1 ring-line">
                          {t}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-auto flex flex-wrap gap-2">
                    {!active && (
                      <Button size="sm" onClick={() => selectChild(c.id)}>
                        Select
                      </Button>
                    )}
                    <Button size="sm" variant="secondary" icon={<Pencil className="size-3.5" />} onClick={() => setEditor(c)} aria-label={`Edit ${c.name}`}>
                      Edit
                    </Button>
                    {confirming === c.id ? (
                      <>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={async () => {
                            try {
                              await removeChild(c.id);
                              notify(`${c.name} removed`, "info");
                            } catch (e) {
                              notify(errorMessage(e), "error");
                            }
                            setConfirming(null);
                          }}
                        >
                          Yes, remove {c.name}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>
                          Keep
                        </Button>
                      </>
                    ) : (
                      <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => setConfirming(c.id)} aria-label={`Remove ${c.name}`}>
                        Remove
                      </Button>
                    )}
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}

      <AnimatePresence>{editor !== null && <ChildEditor key={editor === "new" ? "new" : editor.id} editing={editor === "new" ? null : editor} onDone={() => setEditor(null)} />}</AnimatePresence>
    </Card>
  );
}

function QuickLinks() {
  const { wishlist } = useShortlist();
  const links = [
    { to: paths.wishlist, icon: Heart, title: "Wishlist", body: `${wishlist.length} saved ${wishlist.length === 1 ? "item" : "items"}`, tone: "bg-blush text-blush-ink" },
    { to: paths.orders, icon: Package, title: "My orders", body: "Track every seller's parcel", tone: "bg-sky text-sky-ink" },
    { to: paths.assistant, icon: Bot, title: "AI assistant", body: "Age-safe picks in seconds", tone: "bg-butter text-butter-ink" },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {links.map((l) => (
        <Link key={l.to} to={l.to} data-dash-card className={cn("group flex items-center gap-3 rounded-4xl p-4 shadow-clay transition-transform duration-300 ease-soft hover:-translate-y-1", l.tone)}>
          <span className="flex size-11 items-center justify-center rounded-full bg-paper/70">
            <l.icon className="size-5" aria-hidden />
          </span>
          <span>
            <span className="block font-bold">{l.title}</span>
            <span className="text-sm opacity-85">{l.body}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}

export default function ProfilePage() {
  return (
    <DashboardShell eyebrow="Your nest" title="Profile & children">
      <QuickLinks />
      <AccountCard />
      <ChildrenCard />
    </DashboardShell>
  );
}
