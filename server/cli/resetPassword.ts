import { createDatabase, migrate } from '../db';
import { resetPassword } from '../auth/resetPassword';

/**
 * docker exec brassworth npm run reset-password -- someone@example.com
 *
 * Prints a temporary password once, to stdout only. Exits non-zero when the
 * account is missing or signs in through an identity provider.
 */
async function main(): Promise<number> {
  const email = process.argv[2];
  if (!email) {
    console.error('Usage: npm run reset-password -- someone@example.com');
    return 2;
  }

  const { db, client } = createDatabase();
  try {
    await migrate(client);
    const outcome = await resetPassword(db, email);

    switch (outcome.status) {
      case 'not-found':
        console.error(`No account uses ${email}.`);
        return 1;
      case 'sso-only':
        console.error(
          `${email} signs in through your identity provider and has no password to reset.`
        );
        return 1;
      case 'ok':
        console.log(`Temporary password for ${outcome.email}: ${outcome.temporaryPassword}`);
        console.log('They have been signed out everywhere.');
        console.log('Ask them to sign in and change it in Settings → Account straight away.');
        return 0;
    }
  } finally {
    client.close();
  }
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error('Could not reset the password:', error instanceof Error ? error.message : error);
    process.exit(1);
  }
);
