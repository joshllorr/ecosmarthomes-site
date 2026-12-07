document.addEventListener('DOMContentLoaded', function () {
  const contactForm = document.getElementById('contactForm');
  const formMessage = document.getElementById('formMessage');
  const submitBtn = document.getElementById('contactSubmitBtn');
  const waFallbackBox = document.getElementById('contactWhatsAppFallback');
  const waFallbackBtn = document.getElementById('contactWhatsAppBtn');

  const JOE_WA_NUMBER = '353899812266';

  function buildWhatsAppUrl(data) {
    const lines = [
      "Hi Joe, I just requested a callback on EcoSmartHomes.ie:",
      `Name: ${data.name || 'Homeowner'}`,
      data.phone ? `Phone: ${data.phone}` : null,
      data.email ? `Email: ${data.email}` : null,
      data.county ? `County/Eircode: ${data.county}` : null,
      data.topic ? `Enquiry: ${data.topic}` : null,
      data.message ? `Details: ${data.message}` : null
    ].filter(Boolean);
    return `https://wa.me/${JOE_WA_NUMBER}?text=${encodeURIComponent(lines.join('\n'))}`;
  }

  function trackGoogleAdsConversion(data) {
    if (typeof gtag !== 'function') return;
    const userData = {};
    if (data.email) {
      userData.email = data.email.trim().toLowerCase();
    }
    if (data.phone) {
      let phone = data.phone.trim().replace(/[^\d+]/g, '');
      if (phone.startsWith('0')) {
        phone = '+353' + phone.substring(1);
      } else if (!phone.startsWith('+') && phone.length > 0) {
        phone = '+' + phone;
      }
      userData.phone_number = phone;
    }

    gtag('event', 'conversion', {
      send_to: 'AW-3013797648/7601809802',
      user_data: userData
    });
    gtag('event', 'generate_lead', {
      method: 'callback_form',
      topic: data.topic || 'General'
    });
  }

  function showMessage(text, type) {
    if (!formMessage) return;
    formMessage.textContent = text;
    formMessage.className = 'form-message ' + type;
  }

  function showWhatsAppHandoff(waUrl) {
    if (waFallbackBtn && waUrl) {
      waFallbackBtn.href = waUrl;
    }
    if (waFallbackBox) {
      waFallbackBox.style.display = 'block';
    }
  }

  if (contactForm) {
    contactForm.addEventListener('submit', async function (e) {
      e.preventDefault();

      const formData = new FormData(contactForm);
      const data = {
        name: (formData.get('name') || '').toString().trim(),
        phone: (formData.get('phone') || '').toString().trim(),
        email: (formData.get('email') || '').toString().trim(),
        county: (formData.get('county') || '').toString().trim(),
        topic: (formData.get('topic') || '').toString().trim(),
        message: (formData.get('message') || '').toString().trim(),
        source: 'Homepage Free Callback Form'
      };

      if (!data.name) {
        showMessage('Please enter your name so Joe knows who to ask for.', 'error');
        return;
      }
      if (!data.phone && !data.email) {
        showMessage('Please enter a phone/WhatsApp number or email address so we can reach you.', 'error');
        return;
      }

      const defaultBtnHtml = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = '⏳ Sending Callback Request...';
      }

      const prefilledWaUrl = buildWhatsAppUrl(data);

      try {
        const response = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        });

        let payload = null;
        try {
          payload = await response.json();
        } catch (_) {
          payload = null;
        }

        if (response.ok && (!payload || payload.success !== false)) {
          showMessage(
            '✅ Request received! Joe will call or message you back shortly (Mon–Fri 09:00–17:00). Need a reply right now? Tap WhatsApp below.',
            'success'
          );
          showWhatsAppHandoff((payload && payload.delivery && payload.delivery.whatsappUrl) || prefilledWaUrl);
          trackGoogleAdsConversion(data);
          contactForm.reset();
        } else {
          const errMsg = (payload && payload.error) || 'Could not confirm server delivery, but your WhatsApp link is ready below.';
          showMessage(errMsg, 'error');
          showWhatsAppHandoff(prefilledWaUrl);
        }
      } catch (error) {
        console.error('Contact form network fallback:', error);
        showMessage(
          '⚠️ Temporary connection issue — tap the WhatsApp button below to send your enquiry straight to Joe (089 981 2266).',
          'error'
        );
        showWhatsAppHandoff(prefilledWaUrl);
        trackGoogleAdsConversion(data);
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = defaultBtnHtml || '⚡ Request Free Callback →';
        }
      }
    });
  }

  // Track direct tel: and wa.me clicks across the page
  document.addEventListener('click', function (e) {
    const link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!link || typeof gtag !== 'function') return;
    const href = link.getAttribute('href') || '';
    if (href.startsWith('tel:')) {
      gtag('event', 'generate_lead', { method: 'phone', link_url: href });
    } else if (href.includes('wa.me/')) {
      gtag('event', 'generate_lead', { method: 'whatsapp', link_url: href });
    }
  });
});
