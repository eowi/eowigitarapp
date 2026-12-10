# Kozmos Gitar Asistanı (Yamaha Pacifica HSS · PWA)

iPhone'da ana ekrana eklenerek tek elle rahat kullanılacak şekilde tasarlanmış, Türkçe arayüzlü, kişisel elektro gitar asistanı.

## Özellikler
1. **Yapay Zekâ Destekli Kozmos Ton Üretici (Gemini API):**
   - Şarkı/sanatçı adını yazdığında Kozmos dijital amfinin birebir kontrollerine (`Guitar Vol`, `Delay Lev.`, `Reverb Lev.`, 5 Amfi Modu + `Gain`, 7 Bantlı `-10/+10` EQ, 6 FX Modu + 3 parametre, 3 Reverb Modu + `R.Level/R.Tone/R.Time`, `Delay D.Level/F.Back/D.Time`) özel ayar üretir.
   - Her potans hem görsel ibreyle hem de **"Saat 2 · %70"** gibi kolay okunur saat yönüyle gösterilir; parmakla yukarı/aşağı sürükleyerek anında değiştirilebilir.
   - **Yamaha Pacifica HSS** için Kıta / Nakarat / Solo bazında 5 yollu switch, Volume ve Tone önerileri verir.
   - **Tek dokunuşla hızlı ince ayar** ("Çok Tiz", "Boğuk", "Daha Fazla Gain", "Solo Öne Çıkar" vb.) — API anahtarı giriliyse Gemini ile, çevrimdışıysan anında yerel ton algoritmasıyla çalışır.

2. **Çalım, Akor/Ritim ve Otomatik Kaydırma (Auto-Scroll):**
   - Ton, akort, BPM, bölüm bazlı akor yürüyüşü, sağ el ritim kalıbı.
   - Dışarıdan kopyaladığın tab/sözleri yapıştırıp saklayabileceğin hizalı tab okuyucu + düzenleyici.
   - 3 saniye hazırlanma geri sayımlı, hızı ayarlanabilir pürüzsüz **Otomatik Kaydırma**.
   - **Songsterr**, **Ultimate Guitar**, **AkorClub** ve **YouTube** hızlı arama kısayolları.

3. **Akort Aleti, Metronom ve Tap Tempo + Delay Senkronu:**
   - Web Audio **YIN** algoritmalı, iPhone mikrofonuyla çalışan hassas kromatik akort aleti + Standart, Eb, Drop D, Drop C#, Drop C, Open G, DADGAD ön ayarları ve referans tel sesleri.
   - Lookahead zamanlamalı hassas metronom (4/4, 3/4, 6/8, 7/8, 9/8 vb. ve bölünmeler).
   - **Tap Tempo + Kozmos `D.TIME` Senkronu:** Ekrana ritimle dokunarak BPM ölçer, 1/4, Noktalı 1/8, 1/8, Üçleme için ms ve Kozmos `D.TIME` potans pozisyonunu gösterir; tek tıkla metronoma ve aktif Kozmos tonuna aktarır.

4. **Ters Akor Bulucu:** Etkileşimli klavyede bastığın perdelere dokun, akor adını, alternatiflerini, aralıklarını gör ve sesini dinle.

5. **Solo Haritası:** Aktif şarkının tonuna veya seçtiğin tona göre Minör/Majör Pentatonik, Blues, Doğal Minör, Majör, Dorian, Mixolydian ve Harmonik Minör/Hicaz gamlarını 5 kutu pozisyonuyla görselleştirir.

6. **Repertuar, İlerleme Takibi & Yedekleme:** Durum takibi (`Yeni Başladım` / `Ritim Tamam` / `Solo Çalışılıyor` / `Baştan Sona`), temiz çalım hızı yüzdesi (`%40–%100` ve canlı çalışma BPM'i) ve tek tıkla JSON Dışa/İçe Aktarma.

---

## iPhone'a Kurulum (HTTPS + Ana Ekrana Ekle)

Bu uygulama **sıfır derleme (zero-build)** saf HTML/CSS/ES Modules yapısı kullanır — Node.js veya build adımı gerekmez!

> **Önemli:** iPhone'da mikrofonlu **Akort Aleti** ve çevrimdışı **PWA (Service Worker)** özelliklerinin çalışması için uygulamanın **HTTPS** üzerinden açılması gerekir.

### En Hızlı Yayınlama (1 Dakika · Ücretsiz)
1. **Netlify Drop:** [app.netlify.com/drop](https://app.netlify.com/drop) sayfasını aç ve `kozmos-gitar-asistani` klasörünü sürükleyip bırak. Anında sana özel bir `https://....netlify.app` adresi oluşur.
2. **veya GitHub Pages / Cloudflare Pages:** Klasörü bir GitHub reposuna yükleyip Pages'i aktif et.

### iPhone Ana Ekrana Ekleme
1. Oluşan `https://...` adresini iPhone'da **Safari** ile aç.
2. Alt bardaki **Paylaş (`□↑`)** simgesine dokun.
3. **"Ana Ekrana Ekle"** → **"Ekle"** de.
4. Uygulamayı aç, sağ üstteki **Ayarlar (⚙️)** simgesinden [Google AI Studio](https://aistudio.google.com/apikey) üzerinden aldığın **Gemini API anahtarını** gir ve kaydet (anahtar sadece senin iPhone'unda saklanır).
