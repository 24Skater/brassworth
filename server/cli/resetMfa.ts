import { createDatabase, migrate } from '../db';
import { resetMfa } from '../auth/resetMfa';

/**
 * docker exec brassworth npm run reset-mfa -- someone@example.com
 *
 * Turns off two-step sign-in and deletes the backup codes. Exits non-zero when
 * the account is missing or does not have two-step sign-in on.
 */
async function main(): Promise<number> {
  const email = process.argv[2];
  if (!email) {
    console.error('Usage: npm run reset-mfa -- someone@example.com');
    return 2;
  }

  const { db, client } = createDatabase();
  try {
    await migrate(client);
    const outcome = await resetMfa(db, email);

    switch (outcome.status) {
      case 'not-found':
        console.error(`No account uses ${email}.`);
        return 1;
      case 'not-enabled':
        console.error(`${email} does not have two-step sign-in turned on.`);
        return 1;
      case 'ok':
        console.log(`Two-step sign-in is off for ${outcome.email}.`);
        console.log('Their backup codes are deleted and they have been signed out everywhere.');
        console.log('They sign in with their password alone and can set it up again in Settings.');
        return 0;
    }
  } finally {
    client.close();
  }
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(
      'Could not reset two-step sign-in:',
      error instanceof Error ? error.message : error
    );
    process.exit(1);
  }
);
