/**
 * BARCELONA STORE — Contact Form & Newsletter Handler
 * Validates fields using Regex on client side and submits JSON via Fetch API.
 */

function initContactForm() {
    const form = document.getElementById('contactForm');
    if (!form) return;

    const alertBox = document.getElementById('contactAlert');
    const submitBtn = form.querySelector('button[type="submit"]');

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        setAlert(alertBox, '');

        const payload = {
            full_name: document.getElementById('contactName').value.trim(),
            email: document.getElementById('contactEmail').value.trim(),
            phone: document.getElementById('contactPhone').value.trim(),
            subject: document.getElementById('contactSubject').value.trim(),
            message: document.getElementById('contactMessage').value.trim()
        };

        let valid = true;
        const check = (cond, id, errId, msg) => {
            setFieldError(id, errId, cond ? '' : msg);
            if (!cond) valid = false;
        };

        check(validatePattern('FULL_NAME', payload.full_name), 'contactName', 'contactNameError', 'Enter 3–120 letters only.');
        check(validatePattern('EMAIL', payload.email), 'contactEmail', 'contactEmailError', 'Enter a valid email address.');
        check(!payload.phone || validatePattern('PHONE', payload.phone), 'contactPhone', 'contactPhoneError', 'Enter a valid phone number.');
        check(payload.subject.length >= 3, 'contactSubject', 'contactSubjectError', 'Subject must be at least 3 characters.');
        check(payload.message.length >= 10, 'contactMessage', 'contactMessageError', 'Message must be at least 10 characters.');

        if (!valid) return;

        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending...';

        try {
            const res = await BarcaAPI.request('contact.php', {
                method: 'POST',
                body: payload
            });
            setAlert(alertBox, res.message, 'success');
            showToast('Message sent successfully!', 'success');
            form.reset();
        } catch (err) {
            const msg = err.message === 'BACKEND_OFFLINE'
                ? 'Messages are temporarily unavailable. Please try again shortly.'
                : err.message;
            setAlert(alertBox, msg, 'error');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Send Message';
        }
    });
}

function initNewsletterForms() {
    document.querySelectorAll('.js-newsletter-form').forEach((form) => {
        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            const input = form.querySelector('input[type="email"]');
            const email = input ? input.value.trim() : '';
            if (!validatePattern('EMAIL', email)) {
                showToast('Please enter a valid email address.', 'error');
                return;
            }
            try {
                const res = await BarcaAPI.request('newsletter.php', {
                    method: 'POST',
                    body: { email }
                });
                showToast(res.message, 'success');
                form.reset();
            } catch (err) {
                showToast(
                    err.message === 'BACKEND_OFFLINE'
                        ? 'Newsletter signup is temporarily unavailable. Please try again shortly.'
                        : err.message,
                    'error'
                );
            }
        });
    });
}

document.addEventListener('DOMContentLoaded', () => {
    initContactForm();
    initNewsletterForms();
});
