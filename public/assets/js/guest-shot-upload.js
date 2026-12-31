/* رفع صورة الزائر: بنصغّرها في المتصفح ونحوّلها WebP قبل ما تطلع للسيرفر،
   عشان الرفع يبقى سريع والتخزين يبقى صغير. الصورة بتستنى موافقة قبل النشر. */
(function () {
  var form = document.getElementById('shotsForm');
  if (!form) return;
  var fileInput = document.getElementById('shotFile');
  var nameInput = document.getElementById('shotName');
  var placeInput = document.getElementById('shotPlace');
  var phoneInput = document.getElementById('shotPhone');
  var note = document.getElementById('shotsFormNote');
  var fileName = document.getElementById('shotFileName');
  var button = form.querySelector('button[type="submit"]');

  function say(text, kind) {
    if (!note) return;
    note.hidden = !text;
    note.textContent = text || '';
    note.className = 'shots-form-note' + (kind ? ' is-' + kind : '');
  }

  if (fileInput && fileName) {
    fileInput.addEventListener('change', function () {
      var f = fileInput.files && fileInput.files[0];
      fileName.textContent = f ? f.name : 'اختار صورة من موبايلك';
    });
  }

  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('read')); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('decode')); };
        img.onload = function () {
          var max = 1600;
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          var scale = Math.min(1, max / Math.max(w, h));
          var cw = Math.max(1, Math.round(w * scale));
          var ch = Math.max(1, Math.round(h * scale));
          var canvas = document.createElement('canvas');
          canvas.width = cw; canvas.height = ch;
          canvas.getContext('2d').drawImage(img, 0, 0, cw, ch);
          var webp = canvas.toDataURL('image/webp', 0.82);
          if (webp.indexOf('data:image/webp') === 0) return resolve(webp);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var file = fileInput && fileInput.files && fileInput.files[0];
    if (!file) return say('اختار صورة الأول.', 'error');
    if (!nameInput.value.trim() || !placeInput.value.trim() || !phoneInput.value.trim()) {
      return say('اكتب اسمك والمكان ورقم الموبايل.', 'error');
    }
    if (!/^[0-9+\s-]{8,20}$/.test(phoneInput.value.trim())) return say('رقم الموبايل مش صح.', 'error');
    button.disabled = true;
    say('بنجهّز الصورة…');
    shrink(file).then(function (dataUrl) {
      say('بنرفع الصورة…');
      return fetch('/api/guest-shots', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: nameInput.value.trim(),
          place: placeInput.value.trim(),
          phone: phoneInput.value.trim(),
          image: dataUrl
        })
      }).then(function (res) { return res.json().then(function (body) { return { ok: res.ok, body: body }; }); });
    }).then(function (result) {
      if (!result.ok) {
        say(result.body && result.body.error ? result.body.error : 'ماحصلش رفع. جرّب تاني.', 'error');
        button.disabled = false;
        return;
      }
      form.reset();
      if (fileName) fileName.textContent = 'اختار صورة من موبايلك';
      say('وصلتنا صورتك. هنبص عليها وننشرها لو مناسبة — شكرًا!', 'ok');
      button.disabled = false;
    }).catch(function () {
      say('ماحصلش رفع. جرّب صورة تانية أو حاول تاني بعد شوية.', 'error');
      button.disabled = false;
    });
  });

  /* الصور اللي اتوافق عليها بتظهر تحت الفورم. */
  var list = document.getElementById('guestShotsList');
  if (!list) return;
  fetch('/api/guest-shots').then(function (r) { return r.json(); }).then(function (data) {
    var shots = (data && data.shots) || [];
    if (!shots.length) return;
    var wrap = document.getElementById('guestShots');
    if (wrap) wrap.hidden = false;
    list.innerHTML = shots.map(function (s) {
      var src = '/api/guest-shots/' + encodeURIComponent(s.id) + '.webp';
      return '<figure class="guest-shot"><img src="' + src + '" alt="لقطة من ' + (s.place || '') + ' — ' + (s.name || '') + '" loading="lazy" decoding="async">' +
        '<figcaption><b>' + (s.place || '') + '</b><span>' + (s.name || '') + '</span></figcaption></figure>';
    }).join('');
  }).catch(function () {});
})();
