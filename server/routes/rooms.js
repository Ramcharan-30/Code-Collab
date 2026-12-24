import { Router } from 'express';
import { nanoid } from 'nanoid';
import * as Y from 'yjs';
import { Room } from '../models/Room.js';
import { isSupportedLanguage } from '../config/languages.js';

const router = Router();

const DEFAULT_STARTER_CODE = {
  javascript:
    '// Welcome to CodeCollab!\n// Start typing to collaborate in real time.\n\nfunction greet(name) {\n  return `Hello, ${name}!`;\n}\n\nconsole.log(greet("World"));\n',
  typescript:
    '// Welcome to CodeCollab!\nfunction greet(name: string): string {\n  return `Hello, ${name}!`;\n}\n\nconsole.log(greet("World"));\n',
  python:
    '# Welcome to CodeCollab!\ndef greet(name: str) -> str:\n    return f"Hello, {name}!"\n\nprint(greet("World"))\n',
};

function createInitialYjsBuffer(language, seedStarter = true) {
  const doc = new Y.Doc();
  const yText = doc.getText('monaco');
  const starter = seedStarter ? DEFAULT_STARTER_CODE[language] || '' : '';
  if (starter) {
    yText.insert(0, starter);
  }
  const buffer = Buffer.from(Y.encodeStateAsUpdate(doc));
  doc.destroy();
  return buffer;
}

router.post('/', async (req, res) => {
  try {
    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const title = rawTitle ? rawTitle.slice(0, 120) : 'Untitled Session';
    const requestedLang = req.body?.language;
    const language = isSupportedLanguage(requestedLang) ? requestedLang : 'javascript';
    const seedStarter = req.body?.empty !== true;

    const roomId = nanoid(10);
    const yjsState = createInitialYjsBuffer(language, seedStarter);

    const room = await Room.create({
      roomId,
      title,
      language,
      yjsState,
    });

    res.status(201).json({
      roomId: room.roomId,
      title: room.title,
      language: room.language,
      updatedAt: room.updatedAt,
    });
  } catch (err) {
    console.error('[POST /api/rooms] Error:', err);
    res.status(500).json({ error: 'Failed to create room' });
  }
});

router.get('/:roomId', async (req, res) => {
  try {
    const { roomId } = req.params;
    const room = await Room.findOne({ roomId }).select('roomId title language updatedAt -_id').lean();

    if (!room) {
      return res.status(404).json({ error: 'Room not found' });
    }

    return res.json(room);
  } catch (err) {
    console.error('[GET /api/rooms/:roomId] Error:', err);
    return res.status(500).json({ error: 'Failed to fetch room' });
  }
});

export default router;
