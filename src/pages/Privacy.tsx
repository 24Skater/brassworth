import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Navigation } from '@/components/Navigation';

const operatorContact = import.meta.env.VITE_OPERATOR_CONTACT;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{title}</h2>
      <div className="space-y-2 text-muted-foreground">{children}</div>
    </section>
  );
}

/** What Brassworth keeps, where, and what leaves the device. Plain facts, not a legal policy. */
export default function Privacy() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-background">
      {user ? (
        <Navigation />
      ) : (
        <header className="border-b border-border">
          <div className="container mx-auto px-4 py-4">
            <Link to="/" className="text-2xl font-bold text-foreground">
              Brassworth
            </Link>
          </div>
        </header>
      )}

      <main className="container mx-auto max-w-3xl space-y-8 px-4 py-8">
        <div>
          <h1 className="mb-2 text-3xl font-bold text-foreground">Privacy &amp; data</h1>
          <p className="text-muted-foreground">
            What Brassworth stores, where it is kept, and what leaves your device. This is a plain
            description of how the app works, not a legal policy.
          </p>
          {operatorContact && (
            <p className="mt-2 text-foreground">
              Contact the operator of this server: {operatorContact}
            </p>
          )}
        </div>

        <Section title="What Brassworth stores">
          <p>
            Your account: your name and email address, and in server mode a hash of your password
            (never the password itself).
          </p>
          <p>
            What you put in: properties, items, photos, receipts, serial numbers, prices, loans and
            the names of the people you lend things to.
          </p>
        </Section>

        <Section title="Where it is kept">
          <p>
            Browser-only mode: everything stays in this browser on this device. Clearing the
            browser&apos;s site data deletes it, so keep a backup.
          </p>
          <p>
            Server mode: on the Brassworth server run by whoever operates this install. They are
            responsible for it; contact them about your data.
          </p>
        </Section>

        <Section title="Cookies">
          <p>
            In server mode Brassworth sets one strictly necessary cookie, to keep you signed in.
            Browser-only mode sets none. There are no tracking cookies, analytics or ads.
          </p>
        </Section>

        <Section title="What leaves your device">
          <p>
            Text scanning (reading a data plate or a receipt photo) downloads its engine and English
            language data from the jsDelivr CDN (cdn.jsdelivr.net) the first time you use it. That
            service sees your IP address.
          </p>
          <p>
            Reading a PDF receipt downloads the PDF reader from the cdnjs CDN
            (cdnjs.cloudflare.com), which also sees your IP address.
          </p>
          <p>
            In server mode, your data goes to this install&apos;s server. Apart from these, the app
            itself sends nothing to third parties.
          </p>
        </Section>

        <Section title="Your choices">
          <ul className="list-disc space-y-1 pl-5">
            <li>Export a backup in Settings → Data (property admins).</li>
            <li>Change your name or password in Settings → Account.</li>
            <li>Delete your account in Settings → Account.</li>
          </ul>
        </Section>
      </main>
    </div>
  );
}
