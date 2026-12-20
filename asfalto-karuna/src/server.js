import { openDb } from './db.js';
import { Game } from './game/game.js';
import { createApp } from './web/app.js';

const PORT = Number(process.env.PORT ?? 3000);
const DB_FILE = process.env.DB_FILE ?? new URL('../asfalto.db', import.meta.url).pathname;

const game = new Game(openDb(DB_FILE));
createApp(game).listen(PORT, () => console.log(`👑 Asfalto Karūna: http://localhost:${PORT}  (DB: ${DB_FILE})`));
