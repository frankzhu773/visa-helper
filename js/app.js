document.addEventListener('DOMContentLoaded', function() {
    var uploadZone = document.getElementById('upload-zone');
    var fileInput = document.getElementById('file-input');
    var uploadBtn = document.getElementById('upload-btn');
    var preview = document.getElementById('preview');
    var previewImg = document.getElementById('preview-img');
    var extractBtn = document.getElementById('extract-btn');
    var processing = document.getElementById('processing');
    var progressBar = document.getElementById('progress-bar');
    var progressText = document.getElementById('progress-text');

    var currentImage = null;
    var filledPDFBytes = null;

    // Helper: set a form field value and mark as auto-filled
    function fillField(id, value) {
        var el = document.getElementById(id);
        if (el && value) {
            el.value = value;
            el.classList.add('auto-filled');
        }
    }

    // Helper: select a radio button by name and value, trigger change event
    function fillRadio(name, value) {
        var radio = document.querySelector('input[name="' + name + '"][value="' + value + '"]');
        if (radio) {
            radio.checked = true;
            radio.dispatchEvent(new Event('change', { bubbles: true }));
        }
    }

    // Helper: set document status badge
    function setDocStatus(id, state, text) {
        var el = document.getElementById(id);
        if (!el) return;
        el.className = 'doc-status ' + state;
        el.textContent = text;
    }

    // Step navigation
    function showStep(n) {
        [1,2,3].forEach(function(i) {
            document.getElementById('step-' + i).classList.toggle('hidden', i !== n);
            var ind = document.getElementById('step-ind-' + i);
            ind.classList.remove('active', 'done');
            if (i < n) ind.classList.add('done');
            if (i === n) ind.classList.add('active');
        });
    }

    // ========== PASSPORT UPLOAD (Section 1) ==========
    // Drag and drop
    uploadZone.addEventListener('dragover', function(e) {
        e.preventDefault();
        uploadZone.classList.add('dragover');
    });
    uploadZone.addEventListener('dragleave', function() {
        uploadZone.classList.remove('dragover');
    });
    uploadZone.addEventListener('drop', function(e) {
        e.preventDefault();
        uploadZone.classList.remove('dragover');
        var file = e.dataTransfer.files[0];
        if (file && file.type.startsWith('image/')) handleFile(file);
    });
    uploadBtn.addEventListener('click', function() { fileInput.click(); });
    fileInput.addEventListener('change', function(e) {
        if (e.target.files[0]) handleFile(e.target.files[0]);
    });

    function handleFile(file) {
        var reader = new FileReader();
        reader.onload = function(e) {
            previewImg.src = e.target.result;
            preview.classList.remove('hidden');
            currentImage = e.target.result;
        };
        reader.readAsDataURL(file);
    }

    // Extract passport data
    extractBtn.addEventListener('click', async function() {
        if (!currentImage) return;
        uploadZone.classList.add('hidden');
        preview.classList.add('hidden');
        processing.classList.remove('hidden');
        setDocStatus('status-passport', 'analyzing', 'Analyzing...');

        try {
            progressText.textContent = 'Reading passport...';
            progressBar.style.width = '10%';

            var text = await window.OCR.performOCR(currentImage, function(info) {
                if (info.status === 'recognizing text') {
                    var pct = Math.round(10 + info.progress * 80);
                    progressBar.style.width = pct + '%';
                    progressText.textContent = 'Reading passport... ' + pct + '%';
                }
            });

            progressText.textContent = 'Parsing data...';
            progressBar.style.width = '90%';
            console.log('OCR text:', text);

            var mrz = window.MRZParser.detectMRZ(text);
            var parsed = null;

            if (mrz) {
                parsed = window.MRZParser.parseTD3(mrz.line1, mrz.line2);
                console.log('Parsed MRZ:', parsed);

                var knownDOB = parsed.dateOfBirth ? parsed.dateOfBirth.formatted : '';
                var knownExpiry = parsed.expiryDate ? parsed.expiryDate.formatted : '';
                var vizData = window.MRZParser.parseVisualZone(text, knownDOB, knownExpiry);
                console.log('VIZ data:', vizData);
                parsed.placeOfBirth = vizData.placeOfBirth || '';
                parsed.dateOfIssue = vizData.dateOfIssue || '';
                parsed.placeOfIssue = vizData.placeOfIssue || '';
            }

            progressBar.style.width = '100%';

            if (parsed) {
                progressText.textContent = 'Passport data extracted!';
                populateFields(parsed);
                setDocStatus('status-passport', 'done', 'Extracted');
            } else {
                progressText.textContent = 'Could not detect MRZ. Please fill manually.';
                setDocStatus('status-passport', 'error', 'Failed');
            }
        } catch (err) {
            console.error('Error:', err);
            progressBar.style.width = '100%';
            progressBar.style.background = '#c62828';
            progressText.textContent = 'Error: ' + err.message;
            setDocStatus('status-passport', 'error', 'Error');
            var errDiv = document.createElement('p');
            errDiv.style.cssText = 'color:#c62828;font-size:0.8em;margin-top:10px;';
            errDiv.textContent = 'Check browser console (F12) for details. You can still fill the form manually.';
            processing.appendChild(errDiv);
        }
    });

    function populateFields(parsed) {
        fillField('f-surname', parsed.surname);
        fillField('f-surnameAtBirth', parsed.surname);
        fillField('f-firstName', parsed.givenNames);
        if (parsed.dateOfBirth) fillField('f-dob', parsed.dateOfBirth.formatted);
        var nat = window.COUNTRY_CODES[parsed.nationality] || parsed.nationality;
        fillField('f-nationality', nat);
        fillField('f-countryOfBirth', nat);
        if (parsed.sex === 'M') fillField('f-sex', 'Male');
        if (parsed.sex === 'F') fillField('f-sex', 'Female');
        if (parsed.documentType) {
            var dt = parsed.documentType;
            if (dt === 'P' || dt === 'PO') fillField('f-docType', 'Ordinary passport');
            else if (dt === 'PD') fillField('f-docType', 'Diplomatic passport');
            else if (dt === 'PS') fillField('f-docType', 'Service passport');
        }
        fillField('f-docNumber', parsed.passportNumber);
        if (parsed.dateOfIssue) fillField('f-docIssueDate', parsed.dateOfIssue);
        if (parsed.expiryDate) fillField('f-docValidUntil', parsed.expiryDate.formatted);
        var issuer = window.COUNTRY_CODES[parsed.issuingCountry] || parsed.issuingCountry;
        fillField('f-docIssuedBy', issuer);
        if (parsed.placeOfBirth) fillField('f-placeOfBirth', parsed.placeOfBirth);
    }

    // ========== GEMINI DOCUMENT UPLOADS (Sections 2-5) ==========

    function setupDocUpload(cfg) {
        var btn = document.getElementById(cfg.btnId);
        var input = document.getElementById(cfg.inputId);
        var nameEl = document.getElementById(cfg.nameId);
        var statusId = cfg.statusId;

        btn.addEventListener('click', function() { input.click(); });
        input.addEventListener('change', async function(e) {
            var file = e.target.files[0];
            if (!file) return;

            nameEl.textContent = file.name;
            setDocStatus(statusId, 'analyzing', 'Analyzing...');

            try {
                var dataUrl = await readFileAsDataUrl(file);
                var result = await window.Gemini.analyzeDocument(dataUrl, cfg.prompt);
                console.log(cfg.label + ' result:', result);
                cfg.onResult(result);
                setDocStatus(statusId, 'done', 'Extracted');
            } catch (err) {
                console.error(cfg.label + ' error:', err);
                setDocStatus(statusId, 'error', 'Error');
            }
        });
    }

    function readFileAsDataUrl(file) {
        return new Promise(function(resolve, reject) {
            var reader = new FileReader();
            reader.onload = function(e) { resolve(e.target.result); };
            reader.onerror = function() { reject(new Error('Failed to read file')); };
            reader.readAsDataURL(file);
        });
    }

    // 2. Air Ticket
    setupDocUpload({
        label: 'Air Ticket',
        btnId: 'btn-airticket',
        inputId: 'file-airticket',
        nameId: 'name-airticket',
        statusId: 'status-airticket',
        prompt: 'Extract the following from this air ticket/flight booking document. Return JSON with these fields:\n' +
            '- "destination": the destination country name (e.g. "Italy", "France")\n' +
            '- "firstEntry": the first Schengen country entered (same as destination if direct flight, otherwise the transit/connecting country)\n' +
            '- "arrivalDate": arrival date at destination in DD-MM-YYYY format\n' +
            '- "departureDate": return/departure date from destination in DD-MM-YYYY format\n' +
            'Return ONLY valid JSON, no other text.',
        onResult: function(data) {
            fillField('f-mainDestination', data.destination);
            fillField('f-firstEntry', data.firstEntry);
            fillField('f-arrivalDate', data.arrivalDate);
            fillField('f-departureDate', data.departureDate);
            // Calculate stay duration
            if (data.arrivalDate && data.departureDate) {
                try {
                    var aParts = data.arrivalDate.split('-');
                    var dParts = data.departureDate.split('-');
                    var arrival = new Date(aParts[2], aParts[1] - 1, aParts[0]);
                    var departure = new Date(dParts[2], dParts[1] - 1, dParts[0]);
                    var days = Math.round((departure - arrival) / (1000 * 60 * 60 * 24));
                    if (days > 0) fillField('f-stayDuration', String(days));
                } catch (e) { /* ignore date parse errors */ }
            }
        }
    });

    // 3. Hotel Booking
    setupDocUpload({
        label: 'Hotel Booking',
        btnId: 'btn-hotel',
        inputId: 'file-hotel',
        nameId: 'name-hotel',
        statusId: 'status-hotel',
        prompt: 'Extract the following from this hotel booking/reservation document. Return JSON with these fields:\n' +
            '- "hotelName": the name of the hotel\n' +
            '- "address": the full address of the hotel in a single line, remove any redundant or repeated parts\n' +
            '- "telephone": the hotel telephone number\n' +
            '- "email": the hotel email address\n' +
            'Return ONLY valid JSON, no other text.',
        onResult: function(data) {
            fillField('f-invitingPerson', data.hotelName);
            var addressParts = [data.address];
            if (data.email) addressParts.push(data.email);
            fillField('f-hostAddress', addressParts.join(', '));
            fillField('f-hostTelephone', data.telephone);
        }
    });

    // 4. Bank Statement
    setupDocUpload({
        label: 'Bank Statement',
        btnId: 'btn-bank',
        inputId: 'file-bank',
        nameId: 'name-bank',
        statusId: 'status-bank',
        prompt: 'Extract the residential/mailing address of the account holder from this bank statement. Return JSON with this field:\n' +
            '- "address": the full residential address in a single line, remove any redundant or repeated parts\n' +
            'Return ONLY valid JSON, no other text.',
        onResult: function(data) {
            fillField('f-homeAddress', data.address);
        }
    });

    // 5. Employment Letter
    setupDocUpload({
        label: 'Employment Letter',
        btnId: 'btn-employment',
        inputId: 'file-employment',
        nameId: 'name-employment',
        statusId: 'status-employment',
        prompt: 'Extract the following from this employment letter. Return JSON with these fields:\n' +
            '- "occupation": the employee\'s current job title or occupation\n' +
            '- "employerName": the name of the employer / company\n' +
            '- "employerAddress": the full address of the employer in a single line, remove any redundant or repeated parts\n' +
            '- "employerPhone": the employer\'s telephone number\n' +
            'Return ONLY valid JSON, no other text.',
        onResult: function(data) {
            fillField('f-occupation', data.occupation);
            var empParts = [data.employerName];
            if (data.employerAddress) empParts.push(data.employerAddress);
            if (data.employerPhone) empParts.push('Tel: ' + data.employerPhone);
            fillField('f-employer', empParts.join(', '));
        }
    });

    // 6. PR Re-entry Permit
    setupDocUpload({
        label: 'PR Re-entry Permit',
        btnId: 'btn-reentry',
        inputId: 'file-reentry',
        nameId: 'name-reentry',
        statusId: 'status-reentry',
        prompt: 'Extract the following from this Singapore PR Re-entry Permit document. Return JSON with these fields:\n' +
            '- "nric": the NRIC number (e.g. S1234567A)\n' +
            '- "issueDate": the date of issue in DD-MM-YYYY format\n' +
            '- "validTill": the valid till / expiry date in DD-MM-YYYY format\n' +
            'Return ONLY valid JSON, no other text.',
        onResult: function(data) {
            // National identity number
            fillField('f-nationalId', data.nric);
            // Entry permit sub-fields
            fillField('f-entryPermitIssuedBy', 'Singapore');
            if (data.issueDate) fillField('f-entryPermitFrom', data.issueDate);
            if (data.validTill) fillField('f-entryPermitUntil', data.validTill);
            // Residence section
            fillRadio('residence', 'yes');
            fillField('f-residencePermitType', 'Permanent Resident');
            fillField('f-residencePermitNo', data.nric);
            if (data.validTill) fillField('f-residenceValidUntil', data.validTill);
        }
    });

    // ========== PROCEED TO STEP 2 ==========
    document.getElementById('proceed-to-2').addEventListener('click', function() {
        showStep(2);
    });

    // ========== STEP 2 UI HANDLERS ==========

    // Residence: show/hide details based on radio selection
    document.getElementById('residence-no').addEventListener('change', function() {
        document.getElementById('residence-details').classList.add('hidden');
    });
    document.getElementById('residence-yes').addEventListener('change', function() {
        document.getElementById('residence-details').classList.remove('hidden');
    });

    // Fingerprints: show/hide details based on radio selection
    document.getElementById('fingerprints-no').addEventListener('change', function() {
        document.getElementById('fingerprints-details').classList.add('hidden');
    });
    document.getElementById('fingerprints-yes').addEventListener('change', function() {
        document.getElementById('fingerprints-details').classList.remove('hidden');
    });

    // Purpose: show "Other" text box when "Other" checkbox is checked
    document.getElementById('purpose-other').addEventListener('change', function() {
        document.getElementById('purpose-other-text').classList.toggle('hidden', !this.checked);
    });

    // Cost of travelling: show/hide sections based on radio selection
    document.getElementById('cost-applicant').addEventListener('change', function() {
        document.getElementById('cost-applicant-section').classList.remove('hidden');
        document.getElementById('cost-sponsor-section').classList.add('hidden');
    });
    document.getElementById('cost-sponsor').addEventListener('change', function() {
        document.getElementById('cost-applicant-section').classList.add('hidden');
        document.getElementById('cost-sponsor-section').classList.remove('hidden');
    });

    // Show "Other" text box when "Other" checkbox is checked
    document.getElementById('cost-a-other').addEventListener('change', function() {
        document.getElementById('cost-a-other-text').classList.toggle('hidden', !this.checked);
    });
    document.getElementById('cost-s-other').addEventListener('change', function() {
        document.getElementById('cost-s-other-text').classList.toggle('hidden', !this.checked);
    });
    document.getElementById('sponsor-other').addEventListener('change', function() {
        document.getElementById('sponsor-other-text').classList.remove('hidden');
    });
    document.getElementById('sponsor-field30').addEventListener('change', function() {
        document.getElementById('sponsor-other-text').classList.add('hidden');
    });
    document.getElementById('sponsor-field31').addEventListener('change', function() {
        document.getElementById('sponsor-other-text').classList.add('hidden');
    });

    // ========== COLLECT FORM DATA ==========
    function collectFormData() {
        var data = {};
        var fields = [
            'surname', 'surnameAtBirth', 'firstName', 'dob',
            'placeOfBirth', 'countryOfBirth', 'nationality', 'nationalityBirth',
            'otherNat', 'sex', 'nationalId', 'parentalAuth',
            'docType', 'docNumber', 'docIssueDate', 'docValidUntil', 'docIssuedBy',
            'homeAddress', 'telephone',
            'residencePermitType', 'residencePermitNo', 'residenceValidUntil',
            'occupation', 'employer',
            'purposeDetails', 'mainDestination', 'firstEntry',
            'arrivalDate', 'departureDate', 'stayDuration',
            'fingerprintsDate', 'fingerprintsStickerNo',
            'invitingPerson', 'hostAddress', 'hostTelephone',
            'invitingCompany', 'companyContact', 'companyTelephone',
            'placeDate'
        ];
        fields.forEach(function(f) {
            var el = document.getElementById('f-' + f);
            if (el) data[f] = el.value;
        });

        // Entry permit (field 29) - separate sub-fields for PDF positioning
        var epIssuedBy = document.getElementById('f-entryPermitIssuedBy').value.trim();
        var epFrom = document.getElementById('f-entryPermitFrom').value.trim();
        var epUntil = document.getElementById('f-entryPermitUntil').value.trim();
        if (epIssuedBy) data.entryPermitIssuedBy = epIssuedBy;
        if (epFrom) data.entryPermitFrom = epFrom;
        if (epUntil) data.entryPermitUntil = epUntil;

        // Civil status (field 9)
        var civilStatus = document.querySelector('input[name="civilStatus"]:checked');
        if (civilStatus) data.civilStatus = civilStatus.value;

        // Residence (field 20)
        var residence = document.querySelector('input[name="residence"]:checked');
        if (residence) {
            if (residence.value === 'no') data.residenceNo = 'yes';
            else data.residenceYes = 'yes';
        }

        // Fingerprints (field 28)
        var fingerprints = document.querySelector('input[name="fingerprints"]:checked');
        if (fingerprints) {
            if (fingerprints.value === 'no') data.fingerprintsNo = 'yes';
            else data.fingerprintsYes = 'yes';
        }

        // Purpose (field 23) checkboxes
        var purposeMap = {
            'purpose-tourism': 'purposeTourism', 'purpose-business': 'purposeBusiness',
            'purpose-visiting': 'purposeVisiting', 'purpose-cultural': 'purposeCultural',
            'purpose-sports': 'purposeSports', 'purpose-official': 'purposeOfficial',
            'purpose-medical': 'purposeMedical', 'purpose-study': 'purposeStudy',
            'purpose-transit': 'purposeTransit', 'purpose-other': 'purposeOther'
        };
        for (var id in purposeMap) {
            if (document.getElementById(id).checked) data[purposeMap[id]] = 'yes';
        }
        if (document.getElementById('purpose-other').checked) {
            var purposeOtherText = document.getElementById('purpose-other-text').value.trim();
            if (purposeOtherText) data.purposeOtherText = purposeOtherText;
        }

        // Number of entries (field 27)
        var entries = document.querySelector('input[name="numEntries"]:checked');
        if (entries) {
            if (entries.value === 'single') data.numEntriesSingle = 'yes';
            else if (entries.value === 'two') data.numEntriesTwo = 'yes';
            else if (entries.value === 'multiple') data.numEntriesMulti = 'yes';
        }

        // Build cost fields as individual checkbox values for PDF
        var coveredBy = document.querySelector('input[name="costCoveredBy"]:checked');
        if (coveredBy && coveredBy.value === 'applicant') {
            data.costSelfApplicant = 'yes';
            if (document.getElementById('cost-a-cash').checked) data.costSelfCash = 'yes';
            if (document.getElementById('cost-a-cheques').checked) data.costSelfCheques = 'yes';
            if (document.getElementById('cost-a-credit').checked) data.costSelfCredit = 'yes';
            if (document.getElementById('cost-a-accom').checked) data.costSelfAccom = 'yes';
            if (document.getElementById('cost-a-transport').checked) data.costSelfTransport = 'yes';
            if (document.getElementById('cost-a-other').checked) {
                data.costSelfOther = 'yes';
                var otherText = document.getElementById('cost-a-other-text').value.trim();
                if (otherText) data.costSelfOtherText = otherText;
            }
        } else if (coveredBy && coveredBy.value === 'sponsor') {
            data.costSponsorYes = 'yes';
            // Sponsor reference
            var sponsorRef = document.querySelector('input[name="sponsorRef"]:checked');
            if (sponsorRef) {
                if (sponsorRef.value === 'field30') data.costSponsorField30 = 'yes';
                else if (sponsorRef.value === 'field31') data.costSponsorField31 = 'yes';
                else {
                    data.costSponsorOtherRef = 'yes';
                    var otherSponsor = document.getElementById('sponsor-other-text').value.trim();
                    if (otherSponsor) data.costSponsorOtherRefText = otherSponsor;
                }
            }
            // Sponsor means of support
            if (document.getElementById('cost-s-cash').checked) data.costSpCash = 'yes';
            if (document.getElementById('cost-s-accom').checked) data.costSpAccom = 'yes';
            if (document.getElementById('cost-s-allexp').checked) data.costSpAllExp = 'yes';
            if (document.getElementById('cost-s-transport').checked) data.costSpTransport = 'yes';
            if (document.getElementById('cost-s-other').checked) {
                data.costSpOther = 'yes';
                var otherText = document.getElementById('cost-s-other-text').value.trim();
                if (otherText) data.costSpOtherText = otherText;
            }
        }

        return data;
    }

    // Step 2 -> Step 3: Generate PDF
    document.getElementById('go-to-3').addEventListener('click', async function() {
        var formData = collectFormData();
        console.log('Form data:', formData);

        try {
            var response = await fetch('application-form.pdf');
            var pdfBytes = await response.arrayBuffer();

            filledPDFBytes = await window.PDFFiller.fillPDF(pdfBytes, formData);

            var blob = new Blob([filledPDFBytes], { type: 'application/pdf' });
            var url = URL.createObjectURL(blob);
            document.getElementById('pdf-preview').src = url;

            showStep(3);
        } catch (err) {
            console.error('PDF error:', err);
            alert('Error generating PDF: ' + err.message);
        }
    });

    // Download
    document.getElementById('download-btn').addEventListener('click', function() {
        if (!filledPDFBytes) return;
        var blob = new Blob([filledPDFBytes], { type: 'application/pdf' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'schengen-visa-application-filled.pdf';
        a.click();
        URL.revokeObjectURL(url);
    });

    // Navigation
    document.getElementById('back-to-1').addEventListener('click', function() {
        uploadZone.classList.remove('hidden');
        processing.classList.add('hidden');
        if (currentImage) preview.classList.remove('hidden');
        showStep(1);
    });
    document.getElementById('back-to-2').addEventListener('click', function() { showStep(2); });
    document.getElementById('start-over').addEventListener('click', function() {
        currentImage = null;
        filledPDFBytes = null;
        fileInput.value = '';
        preview.classList.add('hidden');
        processing.classList.add('hidden');
        uploadZone.classList.remove('hidden');
        progressBar.style.width = '0%';
        progressBar.style.background = '';
        // Reset Gemini doc inputs and statuses
        ['airticket', 'hotel', 'bank', 'employment', 'reentry'].forEach(function(key) {
            document.getElementById('file-' + key).value = '';
            document.getElementById('name-' + key).textContent = '';
            setDocStatus('status-' + key, 'required', 'Optional');
        });
        setDocStatus('status-passport', 'required', 'Required');
        // Reset all form fields
        document.querySelectorAll('.auto-filled').forEach(function(el) {
            el.classList.remove('auto-filled');
        });
        document.querySelectorAll('#step-2 input, #step-2 select, #step-2 textarea').forEach(function(el) {
            if (el.type === 'checkbox' || el.type === 'radio') el.checked = false;
            else el.value = '';
        });
        // Reset conditional section visibility
        document.getElementById('residence-details').classList.add('hidden');
        document.getElementById('fingerprints-details').classList.add('hidden');
        document.getElementById('purpose-other-text').classList.add('hidden');
        document.getElementById('cost-applicant-section').classList.add('hidden');
        document.getElementById('cost-sponsor-section').classList.add('hidden');
        document.getElementById('cost-a-other-text').classList.add('hidden');
        document.getElementById('cost-s-other-text').classList.add('hidden');
        document.getElementById('sponsor-other-text').classList.add('hidden');
        // Remove any error messages
        document.querySelectorAll('#processing p').forEach(function(el) {
            if (el.id !== 'progress-text') el.remove();
        });
        showStep(1);
    });
});
