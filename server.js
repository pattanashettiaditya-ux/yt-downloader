const express = require('express');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

// Works on both Windows (local) and Linux (Render)
const YTDLP = process.platform === 'win32'
  ? 'C:\\Users\\adity\\AppData\\Roaming\\Python\\Python314\\Scripts\\yt-dlp.exe'
  : 'yt-dlp';

const app = express();
app.use(express.json());
app.use(express.static(__dirname));

// Get video info
app.post('/info', async (req, res) => {
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: 'URL is required' });

  const args = ['--dump-json', '--no-playlist', url];
  const proc = spawn(YTDLP, args);

  let data = '', err = '';
  proc.stdout.on('data', d => data += d);
  proc.stderr.on('data', d => err += d);

  proc.on('close', code => {
    if (code !== 0) return res.status(500).json({ error: 'Could not fetch video info.' });
    try {
      const info = JSON.parse(data);
      res.json({
        title: info.title,
        thumbnail: info.thumbnail,
        duration: info.duration_string,
        channel: info.channel,
      });
    } catch {
      res.status(500).json({ error: 'Failed to parse video info' });
    }
  });
});

// Download video
app.get('/download', (req, res) => {
  const { url, quality } = req.query;
  if (!url) return res.status(400).json({ error: 'URL is required' });

  const tmpDir = os.tmpdir();
  const outputPath = path.join(tmpDir, 'ytdownload.mp4');

  if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);

  let format;
  if (quality === '1080') format = 'bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[height<=1080][ext=mp4]/best';
  else if (quality === '720') format = 'bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best';
  else if (quality === '480') format = 'bestvideo[height<=480][ext=mp4]+bestaudio[ext=m4a]/best[height<=480][ext=mp4]/best';
  else format = 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best';

  const args = [
    '--no-playlist',
    '-f', format,
    '--merge-output-format', 'mp4',
    '-o', outputPath,
    url
  ];

  console.log('Downloading:', url);
  const proc = spawn(YTDLP, args);

  proc.stdout.on('data', d => console.log('stdout:', d.toString().trim()));
  proc.stderr.on('data', d => console.log('stderr:', d.toString().trim()));

  proc.on('close', code => {
    console.log('Exit code:', code);

    if (code !== 0) return res.status(500).json({ error: 'Download failed.' });
    if (!fs.existsSync(outputPath)) return res.status(500).json({ error: 'File not created.' });

    const stat = fs.statSync(outputPath);
    res.setHeader('Content-Disposition', 'attachment; filename="video.mp4"');
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Length', stat.size);

    const stream = fs.createReadStream(outputPath);
    stream.pipe(res);
    stream.on('close', () => fs.unlink(outputPath, () => {}));
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`✅ YT Downloader running at http://localhost:${PORT}`));
