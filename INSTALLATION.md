# 🚀 دليل التثبيت والإعداد

## الخيار 1️⃣: استخدام أون لاين (الأسهل)

ما عليك سوى فتح الصفحة مباشرة من المتصفح:
```
https://your-domain.com
```

**المميزات:**
- ✅ لا حاجة لتثبيت أي شيء
- ✅ استخدام فوري
- ✅ بياناتك محفوظة محلياً
- ✅ يعمل على جميع الأجهزة

---

## الخيار 2️⃣: تشغيل محلي (للمطورين)

### المتطلبات
- Python 3.6+ أو Node.js 14+
- متصفح حديث
- 100MB مساحة حرة

### خطوات التثبيت

#### 1. انسخ المشروع
```bash
# باستخدام Git
git clone https://github.com/your-username/hudhud-converter.git
cd hudhud-converter

# أو اسحب الملفات يدويًا
```

#### 2. شغّل خادم محلي

**باستخدام Python:**
```bash
# Python 3
python -m http.server 8000

# Python 2
python -m SimpleHTTPServer 8000
```

**باستخدام Node.js:**
```bash
# إذا لم يكن لديك http-server
npm install -g http-server

# شغّل الخادم
http-server -p 8000
```

**باستخدام Live Server (VS Code):**
1. ثبّت امتداد Live Server
2. انقر يمين على `index.html`
3. اختر "Open with Live Server"

#### 3. افتح في المتصفح
```
http://localhost:8000
```

---

## الخيار 3️⃣: نشر على الويب

### نشر على Netlify (الأسهل)

1. **انسخ المستودع على GitHub**:
   ```bash
   git push origin main
   ```

2. **اذهب إلى [Netlify](https://netlify.com)**:
   - انقر "New site from Git"
   - اختر مستودعك
   - انقر "Deploy"

3. **الدومين**:
   - Netlify يعطيك دومين فرعي تلقائياً
   - أو ربط دومينك الخاص

### نشر على GitHub Pages

1. **أنشئ مستودع اسمه** `username.github.io`

2. **ادفع الملفات**:
   ```bash
   git remote add origin https://github.com/username/username.github.io
   git push -u origin main
   ```

3. **الدومين**:
   ```
   https://username.github.io
   ```

### نشر على Cloudflare Pages

1. **ربط مستودعك على GitHub**
2. **Cloudflare يعمل البناء تلقائياً**
3. **الدومين الحر**: `yourname.pages.dev`

### نشر على خادم خاص

```bash
# انسخ الملفات للخادم
scp -r . user@your-server:/var/www/hudhud-converter

# أو عبر FTP
# استخدم أي عميل FTP
```

---

## 📋 متطلبات الخادم

### الحد الأدنى
- **المساحة**: 2MB (الملفات فقط)
- **السرعة**: لا يهم
- **SSL**: موصى به (HTTPS)
- **المعالجة**: لا تحتاج معالجة على السيرفر

### مميز
```
Cloudflare Workers / Vercel / AWS Lambda / Azure Functions
```

---

## 🔧 الإعدادات والمتغيرات

### متغيرات البيئة (غير مطلوبة)
```javascript
// لا توجد متغيرات بيئة مطلوبة
// جميع الإعدادات محلية
```

### Local Storage Keys
```javascript
// لا تعدّل هذه إلا للتطوير
"hudhud-saved-places"   // المواقع المحفوظة
"hudhud-added-links"    // سجل المواقع المضافة
```

---

## 🧹 الصيانة والنظافة

### مسح البيانات المحلية
```javascript
// في Console (F12)
localStorage.removeItem('hudhud-saved-places');
localStorage.removeItem('hudhud-added-links');
localStorage.clear(); // مسح كل شيء
```

### تحديث الملفات
```bash
# اسحب آخر نسخة
git pull origin main

# أعد تحميل الصفحة
Ctrl+Shift+R  # Windows/Linux
Cmd+Shift+R   # Mac
```

---

## 🔐 إجراءات الأمان

### HTTPS (مطلوب)
```
تأكد أن الموقع يعمل على HTTPS
وليس HTTP
```

### Content Security Policy
```html
<!-- إضافة في <head> -->
<meta http-equiv="Content-Security-Policy" 
      content="default-src 'self'; script-src 'self'">
```

### CORS Headers
```
إذا كان الـ API على دومين مختلف:
- يجب تفعيل CORS
- استخدم Cloudflare أو خادم وسيط
```

---

## 📊 المراقبة والإحصائيات

### متابعة الأداء
```bash
# تحقق من سرعة التحميل
# Google PageSpeed Insights: https://pagespeed.web.dev

# أو استخدم DevTools (F12)
# Network tab لرؤية سرعة التحميل
```

### تقارير الأخطاء
```javascript
// لا توجد تقارير تلقائية
// افحص Console (F12) للأخطاء
```

---

## ✅ قائمة التحقق

تأكد من:

- [ ] الملفات متوفرة (`index.html`, `worker.js`)
- [ ] الخادم يعمل بدون أخطاء
- [ ] الصفحة تحميل بسرعة (< 2 ثانية)
- [ ] Local Storage يعمل
- [ ] جميع الأزرار تعمل
- [ ] الواجهة تبدو صحيحة
- [ ] العربية تظهر صحيحة
- [ ] لا توجد أخطاء في Console

---

## 🆘 استكشاف المشاكل

### الصفحة بيضاء
```
✓ تحقق من عنوان URL
✓ أعد تحميل الصفحة (F5)
✓ امسح cache (Ctrl+Shift+Delete)
✓ افتح في متصفح آخر
```

### الأزرار لا تعمل
```
✓ افتح Console (F12)
✓ ابحث عن أخطاء
✓ تأكد من تفعيل JavaScript
```

### Local Storage يرفع
```
✓ افسح مساحة بحذف البيانات القديمة
✓ استخدم متصفح آخر
✓ استورد المواقع من JSON
```

### الروابط لا تعمل
```
✓ تأكد من اتصال الإنترنت
✓ افتح الـ link في علامة تبويب جديدة
✓ جرّب رابط Google كامل
```

---

## 🚀 النشر المتقدم

### مع Cloudflare Workers

```javascript
// dist/server/index.js
// يحتوي على الكود الكامل للـ Workers
// انسخ المحتوى إلى Cloudflare Dashboard
```

### مع Docker

```dockerfile
FROM python:3.9-slim
WORKDIR /app
COPY . .
CMD ["python", "-m", "http.server", "8080"]
```

```bash
# بناء الصورة
docker build -t hudhud-converter .

# تشغيل الحاوية
docker run -p 8080:8080 hudhud-converter
```

---

## 📝 ملاحظات مهمة

1. **Local Storage محدود**:
   - عادة ~5-10 MB
   - استورد مواقعك كـ JSON للنسخ الاحتياطية

2. **العربية**:
   - تأكد أن المتصفح يدعم RTL
   - استخدم متصفع حديث (Chrome 90+, Firefox 88+)

3. **الخصوصية**:
   - جميع البيانات محلية
   - لا توجد مشاركة مع سيرفر
   - لا تتبع ولا إعلانات

---

## 🎓 موارد إضافية

- [MDN Local Storage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage)
- [HTTP Server Comparison](https://en.wikipedia.org/wiki/Comparison_of_web_servers)
- [Cloudflare Workers Docs](https://developers.cloudflare.com/workers/)
- [Git Guide](https://git-scm.com/doc)

---

**استمتع بالتثبيت! 🚀✨**
