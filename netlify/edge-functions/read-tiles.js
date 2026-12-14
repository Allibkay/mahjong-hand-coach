// Netlify Edge Function: reads mahjong tiles from a photo with Claude vision.
// Needs the ANTHROPIC_API_KEY environment variable set in Netlify.
// An Edge Function is used (not a regular Function) because vision calls can
// take longer than the 10 second limit of synchronous Netlify Functions.
import Anthropic from '@anthropic-ai/sdk';

const TILE_CODES = [
  ...['m', 'p', 's'].flatMap((s) => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((r) => `${r}${s}`)),
  'E', 'S', 'W', 'N', 'RD', 'GD', 'WD',
];
const FLOWER_CODES = ['F1', 'F2', 'F3', 'F4', 'S1', 'S2', 'S3', 'S4'];

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['concealed', 'exposed', 'flowers', 'notes'],
  properties: {
    concealed: { type: 'array', items: { type: 'string', enum: TILE_CODES } },
    exposed: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'tile'],
        properties: {
          kind: { type: 'string', enum: ['pung', 'kong', 'chow'] },
          tile: { type: 'string', enum: TILE_CODES },
        },
      },
    },
    flowers: { type: 'array', items: { type: 'string', enum: FLOWER_CODES } },
    notes: { type: 'string' },
  },
};

const PROMPT = `You are reading a photo of one player's Hong Kong mahjong hand.
List every tile you can see, left to right, using these codes:
- Characters (red/black Chinese numeral over 萬): 1m-9m
- Coins / dots / circles: 1p-9p (count the circles)
- Bamboo / sticks: 1s-9s (the 1 of bamboo is drawn as a bird; count the sticks)
- Winds: E (東), S (南), W (西), N (北)
- Dragons: RD = red 中 (may show "C"), GD = green 發 (may show "F"), WD = white dragon (blank tile, often with a blue border or frame)
- Flowers / seasons: these have a small number 1-4 in a corner. Red-numbered set (plum 梅, orchid 蘭, chrysanthemum 菊, bamboo 竹) = F1-F4. Blue-numbered set (seasons 春 夏 秋 冬) = S1-S4.

Put flowers only in "flowers". If some tiles are clearly set apart or face up on the table as declared sets (Pung = 3 identical, Kong = 4 identical, Chow = 3 in a row of one suit), list each as an "exposed" set with its kind and its lowest tile, and leave those tiles out of "concealed". Otherwise put all non-flower tiles in "concealed".
A normal hand has 13 or 14 non-flower tiles. Do not invent tiles to reach that count: list only what you can see.
In "notes", briefly mention any tile you were unsure about (one short sentence), or leave it empty.`;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export default async (request) => {
  if (request.method !== 'POST') return json({ error: 'Use POST' }, 405);
  const apiKey = Netlify.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) {
    return json({ error: 'Photo reading is not set up yet (ANTHROPIC_API_KEY is missing).' }, 503);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Bad request body' }, 400);
  }
  const { image, mediaType } = body || {};
  if (typeof image !== 'string' || !/^image\/(jpeg|png|webp|gif)$/.test(mediaType || '')) {
    return json({ error: 'Send { image: <base64>, mediaType: "image/jpeg" }' }, 400);
  }
  if (image.length > 7_000_000) return json({ error: 'Image too large' }, 413);

  const client = new Anthropic({ apiKey });
  try {
    const response = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mediaType, data: image } },
            { type: 'text', text: PROMPT },
          ],
        },
      ],
    });
    if (response.stop_reason === 'refusal') {
      return json({ error: 'The photo could not be read.' }, 422);
    }
    const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    const parsed = JSON.parse(text);
    return json(parsed);
  } catch (err) {
    if (err instanceof Anthropic.APIError) {
      console.error('Anthropic API error', err.status, err.message);
      const reason = err.status === 401 ? 'the API key was rejected'
        : err.status === 429 ? 'too many requests, try again in a minute'
        : err.status ?? 'network';
      return json({ error: `Photo reading failed (${reason}).` }, 502);
    }
    console.error(err);
    return json({ error: 'Photo reading failed.' }, 500);
  }
};

export const config = { path: '/api/read-tiles' };
