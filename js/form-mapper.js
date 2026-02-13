function mapDocType(typeCode) {
    if (!typeCode) return '';
    if (typeCode === 'P' || typeCode === 'PO') return 'ordinary';
    if (typeCode === 'PD') return 'diplomatic';
    if (typeCode === 'PS') return 'service';
    return 'ordinary';
}

function setRadio(name, value) {
    const radio = document.querySelector('input[name="' + name + '"][value="' + value + '"]');
    if (radio) {
        radio.checked = true;
        radio.classList.add('auto-filled');
    }
}

function setInput(id, value) {
    const el = document.getElementById(id);
    if (el && value) {
        el.value = value;
        el.classList.add('auto-filled');
        el.dispatchEvent(new Event('change', { bubbles: true }));
    }
}

function mapToForm(parsed) {
    if (!parsed) return;

    // Text fields
    setInput('surname', parsed.surname || '');
    setInput('surname-birth', parsed.surname || '');
    setInput('firstname', parsed.givenNames || '');

    // Date of birth in DD-MM-YYYY format
    if (parsed.dateOfBirth) {
        setInput('dob', parsed.dateOfBirth.formatted);
    }

    // Country fields
    var nat = window.COUNTRY_CODES[parsed.nationality] || '';
    setInput('nationality', nat);
    setInput('country-birth', nat);

    // Sex - radio button
    if (parsed.sex === 'M') {
        setRadio('sex', 'male');
    } else if (parsed.sex === 'F') {
        setRadio('sex', 'female');
    }

    // Travel document type - radio
    var docType = mapDocType(parsed.documentType);
    if (docType) {
        setRadio('doc-type', docType);
    }

    // Document fields
    setInput('doc-number', parsed.passportNumber || '');

    // Valid until in DD-MM-YYYY
    if (parsed.expiryDate) {
        setInput('doc-valid-until', parsed.expiryDate.formatted);
    }

    // Issued by
    var issuer = window.COUNTRY_CODES[parsed.issuingCountry] || '';
    setInput('doc-issued-by', issuer);
}

function clearAutoFill() {
    document.querySelectorAll('.auto-filled').forEach(function(el) {
        if (el.type === 'radio' || el.type === 'checkbox') {
            el.checked = false;
        } else {
            el.value = '';
        }
        el.classList.remove('auto-filled');
    });
}

window.FormMapper = { mapToForm: mapToForm, clearAutoFill: clearAutoFill };