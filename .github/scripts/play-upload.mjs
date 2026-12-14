// Uploads an Android App Bundle to a Google Play testing track with the Play Developer API (one "edit":
// create, upload bundle, set the track release, commit). Used by .github/workflows/release.yml.
//
//   node .github/scripts/play-upload.mjs <file.aab>
//   env: TOKEN (OAuth access token, androidpublisher scope), PACKAGE_NAME, TRACK, VERSION, NOTES_B64 (optional)
//
// While the app has never been published, Play only accepts "draft" releases; the script retries as a draft
// so the release waits in Play Console for Chad to roll out. If Play already has this version code (for example
// the first build, which Google requires to be uploaded by hand), it skips the upload and exits successfully.
import { readFileSync } from 'node:fs';

const [file] = process.argv.slice(2);
const { TOKEN, PACKAGE_NAME, TRACK, VERSION, NOTES_B64 } = process.env;
if (!file || !TOKEN || !PACKAGE_NAME || !TRACK || !VERSION) throw new Error('missing argument or environment variable');
const notes = NOTES_B64 ? Buffer.from(NOTES_B64, 'base64').toString('utf8') : '';

const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE_NAME}`;
const upload = `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${PACKAGE_NAME}`;

async function call(method, url, body, type = 'application/json') {
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${TOKEN}`, ...(body ? { 'Content-Type': type } : {}) },
    body: body && type === 'application/json' ? JSON.stringify(body) : body
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    const err = new Error(`${method} ${url.replace(/\?.*/, '')}: ${res.status} ${data.error?.message || text}`);
    err.message_ = data.error?.message || text;
    throw err;
  }
  return data;
}

const edit = await call('POST', `${base}/edits`, {});
const e = `${base}/edits/${edit.id}`;
let versionCode;
try {
  const bundle = await call('POST', `${upload}/edits/${edit.id}/bundles?uploadType=media`, readFileSync(file), 'application/octet-stream');
  versionCode = String(bundle.versionCode);
  console.log(`Uploaded bundle: version ${VERSION}, version code ${versionCode}`);
} catch (err) {
  if (/already been used|version code .* already/i.test(err.message_ || '')) {
    console.log(`::notice::Google Play already has this version code (${VERSION}): skipping the upload.`);
    await call('DELETE', e).catch(() => {});
    process.exit(0);
  }
  throw err;
}

async function release(status) {
  await call('PUT', `${e}/tracks/${TRACK}`, {
    track: TRACK,
    releases: [{
      name: VERSION,
      versionCodes: [versionCode],
      status,
      ...(notes ? { releaseNotes: [{ language: 'en-US', text: notes }] } : {})
    }]
  });
  await call('POST', `${e}:commit`);
  console.log(`Released ${VERSION} to the "${TRACK}" track as ${status}.`);
}

try {
  await release('completed');
} catch (err) {
  if (!/draft app/i.test(err.message_ || '')) throw err;
  console.log('::notice::The app is still a draft in Play Console: saving this release as a draft to roll out there.');
  await release('draft');
}
