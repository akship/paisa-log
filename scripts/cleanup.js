/* eslint-disable @typescript-eslint/no-require-imports */
const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

const serviceAccountPath = path.join(__dirname, '..', 'serviceAccountKey.json');
if (!fs.existsSync(serviceAccountPath)) {
  console.error('❌ ERROR: Missing serviceAccountKey.json');
  console.error('Please generate a private key from Firebase Console -> Project Settings -> Service Accounts');
  console.error('Save it as "serviceAccountKey.json" in the root of your project.');
  process.exit(1);
}

const serviceAccount = require(serviceAccountPath);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();
const auth = admin.auth();

async function cleanupOldTempUsers() {
  console.log('🧹 Starting cleanup of expired temporary profiles...');
  const now = new Date();

  const snapshot = await db.collection('public_profiles')
    .where('isAnonymous', '==', true)
    .where('expiresAt', '<', now)
    .get();

  if (snapshot.empty) {
    console.log('✨ No expired temporary users found. Everything is clean!');
    return;
  }

  console.log(`Found ${snapshot.size} expired temporary users.`);
  let deletedCount = 0;

  for (const doc of snapshot.docs) {
    const user = doc.data();
    console.log(`Deleting temporary user: ${user.uid} (${user.displayName || 'Unnamed'})`);

    try {
      try {
        await auth.deleteUser(user.uid);
      } catch (authErr) {
        if (authErr.code === 'auth/user-not-found') {
          console.log('   - User not found in Auth (already deleted)');
        } else {
          throw authErr;
        }
      }

      await doc.ref.delete();
      console.log(`   ✅ Successfully deleted ${user.uid}`);
      deletedCount++;
    } catch (error) {
      console.error(`   ❌ Failed to delete ${user.uid}:`, error);
    }
  }

  console.log(`🎉 Cleanup complete! Successfully deleted ${deletedCount} users.`);
  process.exit(0);
}

cleanupOldTempUsers().catch(console.error);
