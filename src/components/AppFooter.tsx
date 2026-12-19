import { Link } from 'react-router-dom';

const REPO_URL = 'https://github.com/24Skater/brassworth';

/** Shown under every page: the version, and where to go with questions or problems. */
export function AppFooter() {
  return (
    <footer className="border-t border-border">
      <div className="container mx-auto flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-6 text-sm text-muted-foreground">
        <span>Brassworth v{__APP_VERSION__}</span>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
          <Link to="/privacy" className="underline-offset-4 hover:text-foreground hover:underline">
            Privacy &amp; data
          </Link>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="underline-offset-4 hover:text-foreground hover:underline"
          >
            Source code
          </a>
          <a
            href={`${REPO_URL}/issues`}
            target="_blank"
            rel="noreferrer"
            className="underline-offset-4 hover:text-foreground hover:underline"
          >
            Report a problem
          </a>
        </nav>
      </div>
    </footer>
  );
}
