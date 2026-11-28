const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

// 🔍 دوال المعالجة (من worker.js)
function geohash(lat, lng) {
  const alphabet = '0123456789bcdefghjkmnpqrstuvwxyz';
  const latitude = [-90, 90], longitude = [-180, 180];
  let code = '', value = 0;
  for (let bit = 0; bit < 60; bit++) {
    const [coordinate, bounds] = bit % 2 ? [lat, latitude] : [lng, longitude];
    const middle = (bounds[0] + bounds[1]) / 2;
    const upper = coordinate >= middle;
    bounds[upper ? 0 : 1] = middle;
    value = value * 2 + Number(upper);
    if (bit % 5 === 4) {
      code += alphabet[value];
      value = 0;
    }
  }
  return code;
}

const mainHost = /^(?:(?:www|maps)\.)?google\.(?:com(?:\.sa)?|sa|co\.uk)$/;
function allowed(urlObj) {
  return urlObj.protocol === 'https:' && !urlObj.username && !urlObj.password && !urlObj.port &&
    (mainHost.test(urlObj.hostname) || urlObj.hostname === 'maps.app.goo.gl' ||
     (urlObj.hostname === 'goo.gl' && urlObj.pathname.startsWith('/maps/')));
}

function decode(text) {
  try { return decodeURIComponent(text); } catch { return text; }
}

function parsePlace(urlObj, sharedName = '') {
  const path = decode(urlObj.pathname);
  const data = path + (urlObj.searchParams.get('data') || '');
  const pair = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/;
  const explicit = ['query', 'q', 'destination', 'll'].map(key => urlObj.searchParams.get(key) || '');
  const slug = path.match(/\/maps\/place\/([^/]+)/)?.[1]?.replace(/\+/g, ' ').trim() || '';
  const pin = data.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/)
    || data.match(/!2d(-?\d+(?:\.\d+)?)!3d(-?\d+(?:\.\d+)?)/)?.map((part, i, all) => i ? all[3 - i] : part);
  const center = path.match(/\/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  const namedView = /\/maps\/(?:place|search|dir)\//.test(path);
  const coords = pin || explicit.map(value => value.match(pair)).find(Boolean)
    || slug.match(pair) || (!namedView && center);

  if (!coords || Math.abs(Number(coords[1])) > 90 || Math.abs(Number(coords[2])) > 180) {
    throw new Error('لم أجد إحداثيات المكان. افتح بطاقة المكان في Google Maps واختر مشاركة، ثم جرّب الرابط الجديد.');
  }

  const name = [sharedName, slug, ...explicit].find(value => value && !value.startsWith('@') && !pair.test(value)) || '';
  return { name: name.slice(0, 250), link: 'https://l.hudhud.sa/l/' + geohash(Number(coords[1]), Number(coords[2])) };
}

async function expand(urlObj) {
  if (mainHost.test(urlObj.hostname)) return urlObj;

  const signal = AbortSignal.timeout(8500);
  for (let hops = 0; hops < 5; hops++) {
    if (!allowed(urlObj)) break;
    if (mainHost.test(urlObj.hostname)) return urlObj;

    try {
      const response = await fetch(urlObj.toString(), {
        redirect: 'manual',
        signal,
        headers: { 'User-Agent': 'Mozilla/5.0' }
      });
      const location = response.headers.get('Location');

      if (response.status < 300 || response.status >= 400 || !location) break;
      urlObj = new URL(location, urlObj);
    } catch (e) {
      break;
    }
  }

  throw new Error('تعذّر فتح الرابط المختصر. جرّب نسخ الرابط الكامل بعد فتحه في المتصفح.');
}

// 🚀 إنشاء الخادم
const server = http.createServer(async (req, res) => {
  // ضبط CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  // معالج API التحويل
  if (req.method === 'POST' && req.url === '/api/convert') {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
      if (body.length > 32768) {
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'نص المشاركة طويل جدًا.' }));
      }
    });

    req.on('end', async () => {
      try {
        if (body.length > 8192) throw new Error('نص المشاركة طويل جدًا.');

        const match = body.match(/https:\/\/[^\s<>"،]+/i);
        if (!match) throw new Error('الصق رابط مشاركة من خرائط Google.');

        const urlObj = new URL(match[0]);
        if (!allowed(urlObj)) throw new Error('استخدم رابطًا مباشرًا من خرائط Google.');

        const prefix = body.slice(0, match.index).trim().replace(/[：:]$/, '').trim();

        let expanded;
        try {
          expanded = await expand(urlObj);
        } catch (e) {
          throw new Error('تعذّر فتح الرابط المختصر. جرّب نسخ الرابط الكامل بعد فتحه في المتصفح.');
        }

        const result = parsePlace(expanded, prefix);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
      } catch (error) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        const message = error instanceof TypeError
          ? 'تحقّق من رابط خرائط Google.'
          : error.message;
        res.end(JSON.stringify({ error: message }));
      }
    });
    return;
  }

  // معالج الملفات الثابتة
  let filePath = req.url === '/' ? '/index.html' : req.url;
  filePath = path.join(__dirname, filePath);

  // منع الوصول خارج المجلد
  if (!filePath.startsWith(__dirname)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!DOCTYPE html><html><body><h1>404 - الملف غير موجود</h1></body></html>');
      return;
    }

    const ext = path.extname(filePath);
    const contentTypes = {
      '.html': 'text/html; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.json': 'application/json',
      '.css': 'text/css',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
      '.ico': 'image/x-icon'
    };

    res.writeHead(200, { 'Content-Type': contentTypes[ext] || 'text/plain' });
    res.end(data);
  });
});

// الاستماع على المنفذ
const PORT = 8080;
server.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════╗
║  🚀 محوّل هدهد - سيرفر محلي           ║
╚════════════════════════════════════════╝

✅ السيرفر يعمل على:
   👉 http://localhost:${PORT}

📝 الميزات:
   ✓ تحويل روابط Google Maps
   ✓ استيراد ملفات JSON
   ✓ مكتبة المواقع المحفوظة
   ✓ CORS مفعّل

🛑 للإيقاف: Ctrl+C

  `);
});

// معالجة الأخطاء
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`❌ المنفذ ${PORT} مستخدم بالفعل!`);
    console.log('💡 جرّب منفذ آخر:');
    console.log(`   node server.js 3000`);
  } else {
    console.error('❌ خطأ في السيرفر:', err);
  }
  process.exit(1);
});

// معالجة الإغلاق
process.on('SIGINT', () => {
  console.log('\n👋 إغلاق السيرفر...');
  server.close(() => {
    console.log('✅ تم الإغلاق بنجاح');
    process.exit(0);
  });
});
