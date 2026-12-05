/**
 * Repair broken Unsplash menu image URLs (HEAD 404) without changing product data.
 */
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const pool = require('../src/db/pool');

const FALLBACK = 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=600&h=400&fit=crop&auto=format&q=80';

const REPLACEMENTS = {
  'photo-1510693206972-b804ba2e5f28': // omelettes
    'https://images.unsplash.com/photo-1525351484163-7529414344d8?w=600&h=400&fit=crop&auto=format&q=80',
  'photo-1484723091730-1bd46eb04256': // french toast
    'https://images.unsplash.com/photo-1482049016687-2d3e1b311543?w=600&h=400&fit=crop&auto=format&q=80',
  'photo-1567620906634-91e1b67443c7': // pancakes
    'https://images.unsplash.com/photo-1528207776546-365bb710ee93?w=600&h=400&fit=crop&auto=format&q=80',
  'photo-1527477396000-e27173b8ba9f': // wings
    'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=600&h=400&fit=crop&auto=format&q=80',
  'photo-1539252554453-80ab76a2c8b4': // panini
    'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=600&h=400&fit=crop&auto=format&q=80',
  'photo-1569864358642-9d4483892c6f': // macaron
    'https://images.unsplash.com/photo-1558326561-8e43be9909b1?w=600&h=400&fit=crop&auto=format&q=80',
  'photo-1616541823729-00fe5ed7c8b0': // red velvet
    'https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=600&h=400&fit=crop&auto=format&q=80',
  'photo-1622543925917-763c34f1f1c9': // energy drink
    'https://images.unsplash.com/photo-1629203851122-3726ecdf080e?w=600&h=400&fit=crop&auto=format&q=80',
  'photo-1505252585461-04db1eb8223c': // smoothie
    'https://images.unsplash.com/photo-1623065422902-30a2d94b9d5d?w=600&h=400&fit=crop&auto=format&q=80',
  'photo-1484723091739-30a097e8f929': // french toast alt
    'https://images.unsplash.com/photo-1482049016687-2d3e1b311543?w=600&h=400&fit=crop&auto=format&q=80',
};

function cleanUrl(url) {
  return String(url || '')
    .replace(/&sig=[^&]*/g, '')
    .replace(/\?&/, '?')
    .replace(/&&+/g, '&')
    .replace(/\?$/, '');
}

function mapReplacement(url) {
  const cleaned = cleanUrl(url);
  for (const [badId, goodUrl] of Object.entries(REPLACEMENTS)) {
    if (cleaned.includes(badId)) return goodUrl;
  }
  if (!cleaned.includes('auto=format')) {
    return cleaned.includes('?')
      ? `${cleaned}&auto=format`
      : `${cleaned}?w=600&h=400&fit=crop&auto=format&q=80`;
  }
  return cleaned;
}

async function headOk(url) {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.ok;
  } catch {
    return false;
  }
}

async function main() {
  const { rows } = await pool.query(
    `SELECT id, name, image_url FROM menu_items WHERE is_active = TRUE`
  );

  let updated = 0;
  let stillBroken = 0;

  for (const row of rows) {
    let next = mapReplacement(row.image_url);
    if (!(await headOk(next))) {
      // try category-ish fallback once
      next = FALLBACK;
      if (!(await headOk(next))) {
        stillBroken += 1;
        console.log('UNFIXED', row.name);
        continue;
      }
    }

    if (next !== row.image_url) {
      await pool.query(`UPDATE menu_items SET image_url = $1, updated_at = NOW() WHERE id = $2`, [
        next,
        row.id,
      ]);
      updated += 1;
      console.log('FIXED', row.name);
    }
  }

  // Also strip sig params / normalize remaining
  await pool.query(`
    UPDATE menu_items
    SET image_url = regexp_replace(image_url, '&sig=[^&]*', '', 'g'),
        updated_at = NOW()
    WHERE image_url ILIKE '%&sig=%'
  `);

  console.log(JSON.stringify({ scanned: rows.length, updated, stillBroken }));
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
