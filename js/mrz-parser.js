// MRZ Parser - ICAO 9303 TD3 format (passports)
// Two lines of 44 characters each

/**
 * Common OCR misreadings in MRZ context.
 * Apply corrections based on whether a position expects a digit or letter.
 */
const ALPHA_TO_DIGIT = { 'O': '0', 'I': '1', 'l': '1', 'B': '8', 'S': '5', 'G': '6', 'Z': '2', 'D': '0' };
const DIGIT_TO_ALPHA = { '0': 'O', '1': 'I', '2': 'Z', '5': 'S', '6': 'G', '8': 'B' };

/**
 * Calculate MRZ check digit using 7-3-1 weighting.
 */
function calculateCheckDigit(input) {
    const weights = [7, 3, 1];
    let sum = 0;
    for (let i = 0; i < input.length; i++) {
        const ch = input[i];
        let value;
        if (ch >= '0' && ch <= '9') {
            value = parseInt(ch);
        } else if (ch >= 'A' && ch <= 'Z') {
            value = ch.charCodeAt(0) - 55; // A=10, B=11, ..., Z=35
        } else {
            value = 0; // '<' filler
        }
        sum += value * weights[i % 3];
    }
    return sum % 10;
}

/**
 * Validate a check digit against computed value.
 */
function validateCheckDigit(data, expectedDigit) {
    const expected = parseInt(expectedDigit);
    if (isNaN(expected)) return false;
    return calculateCheckDigit(data) === expected;
}

/**
 * Clean a raw OCR line: keep only valid MRZ characters.
 */
function cleanMRZLine(line) {
    return line
        .replace(/\s/g, '')
        .replace(/[^A-Z0-9<]/gi, '')
        .toUpperCase();
}

/**
 * Fix OCR misreadings of '<' filler as K or L.
 * In MRZ, '<' in OCR-B font is often misread as K or L.
 * Strategy: sequences of 3+ chars from {K, L, <} containing at least one '<'
 * are all converted to '<'. Also, runs of 5+ K/L without '<' are likely fillers.
 */
function fixOCRFillers(line) {
    return line.replace(/[<KL]+/g, function(match) {
        // If contains at least one real <, all K/L in the run are misreads
        if (match.indexOf('<') !== -1 && match.length >= 2) {
            return '<'.repeat(match.length);
        }
        // 5+ consecutive K/L without any < are also likely fillers
        if (match.length >= 5) {
            return '<'.repeat(match.length);
        }
        return match;
    });
}

/**
 * Apply OCR corrections to a line based on known field positions.
 * Line 2 positions: 0-8 passport (alphanum), 9 check (digit),
 * 10-12 nationality (alpha), 13-18 DOB (digit), 19 check (digit),
 * 20 sex (alpha), 21-26 expiry (digit), 27 check (digit),
 * 28-41 optional (alphanum), 42 check (digit), 43 composite check (digit).
 */
function correctLine2(line) {
    if (line.length < 44) return line;
    const chars = line.split('');

    // Digit-only positions
    const digitPositions = [9, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 24, 25, 26, 27, 42, 43];
    // Alpha-only positions
    const alphaPositions = [10, 11, 12, 20];

    digitPositions.forEach(pos => {
        if (ALPHA_TO_DIGIT[chars[pos]]) {
            chars[pos] = ALPHA_TO_DIGIT[chars[pos]];
        }
    });

    alphaPositions.forEach(pos => {
        if (DIGIT_TO_ALPHA[chars[pos]]) {
            chars[pos] = DIGIT_TO_ALPHA[chars[pos]];
        }
    });

    return chars.join('');
}

/**
 * Detect MRZ lines from full OCR text output.
 * Returns { line1, line2 } or null if not found.
 */
function detectMRZ(ocrText) {
    // Clean lines and apply filler fix (K/L → <), allow longer lines (OCR may add chars)
    const lines = ocrText.split(/\n/)
        .map(l => fixOCRFillers(cleanMRZLine(l)))
        .filter(l => l.length >= 30);

    console.log('[MRZ] Candidate lines:', lines.map(l => l.length + ': ' + l.substring(0, 50)));

    // Find line starting with P (passport line 1)
    let line1Index = -1;
    for (let i = 0; i < lines.length; i++) {
        if (/^P[<A-Z]/.test(lines[i])) {
            line1Index = i;
            break;
        }
    }

    if (line1Index === -1) {
        // Try looser match: any line starting with P that has < or was long enough
        for (let i = 0; i < lines.length; i++) {
            if (lines[i][0] === 'P' && lines[i].length >= 40) {
                line1Index = i;
                break;
            }
        }
    }

    if (line1Index === -1) return null;

    // Fix 'O' at position 1 → '<' (common OCR misread for passport type indicator)
    let l1 = lines[line1Index];
    if (l1[1] === 'O' && /^[A-Z]{3}$/.test(l1.substring(2, 5))) {
        l1 = l1[0] + '<' + l1.substring(2);
    }

    // Line 2 is the next line with enough alphanumeric content
    let l2 = null;
    for (let i = line1Index + 1; i < lines.length; i++) {
        if (lines[i].length >= 30) {
            l2 = lines[i];
            break;
        }
    }

    // Also check the line immediately before line1 as line2 candidate (OCR may reverse order)
    if (!l2 && line1Index > 0 && lines[line1Index - 1].length >= 30) {
        l2 = lines[line1Index - 1];
    }

    if (!l2) return null;

    // Pad or trim to exactly 44 characters
    l1 = l1.substring(0, 44).padEnd(44, '<');
    l2 = l2.substring(0, 44).padEnd(44, '<');

    // Apply OCR corrections to line 2
    l2 = correctLine2(l2);

    console.log('[MRZ] Line 1:', l1);
    console.log('[MRZ] Line 2:', l2);

    return { line1: l1, line2: l2 };
}

/**
 * Extract surname and given names from MRZ name field.
 */
function extractNames(nameField) {
    const parts = nameField.split('<<');
    const surname = (parts[0] || '').replace(/</g, ' ').trim();
    const givenNames = (parts.slice(1).join(' ') || '').replace(/</g, ' ').trim();
    return { surname, givenNames };
}

/**
 * Parse YYMMDD date from MRZ.
 * Pivot: YY > 50 => 19XX, YY <= 50 => 20XX (works for both DOB and expiry).
 */
function parseMRZDate(yymmdd) {
    const yy = parseInt(yymmdd.substring(0, 2));
    const mm = yymmdd.substring(2, 4);
    const dd = yymmdd.substring(4, 6);
    const year = yy > 50 ? 1900 + yy : 2000 + yy;
    return {
        year,
        month: mm,
        day: dd,
        formatted: `${dd}/${mm}/${year}`,
        iso: `${year}-${mm}-${dd}`
    };
}

/**
 * Parse TD3 MRZ (passport format: 2 lines x 44 chars).
 */
function parseTD3(line1, line2) {
    const docType = line1.substring(0, 2).replace(/</g, '').trim();
    const issuingCountry = line1.substring(2, 5).replace(/</g, '');
    const nameField = line1.substring(5, 44);
    const { surname, givenNames } = extractNames(nameField);

    const passportNumber = line2.substring(0, 9).replace(/</g, '');
    const passportCheckDigit = line2[9];
    const nationality = line2.substring(10, 13).replace(/</g, '');
    const dobRaw = line2.substring(13, 19);
    const dobCheckDigit = line2[19];
    const sex = line2[20];
    const expiryRaw = line2.substring(21, 27);
    const expiryCheckDigit = line2[27];
    const personalNumber = line2.substring(28, 42).replace(/</g, '');
    const personalNumberCheckDigit = line2[42];
    const compositeCheckDigit = line2[43];

    // Validate check digits
    const passportValid = validateCheckDigit(line2.substring(0, 9), passportCheckDigit);
    const dobValid = validateCheckDigit(dobRaw, dobCheckDigit);
    const expiryValid = validateCheckDigit(expiryRaw, expiryCheckDigit);

    // Composite check digit covers: passport+check, DOB+check, expiry+check, personal+check
    const compositeData = line2.substring(0, 10) + line2.substring(13, 20) + line2.substring(21, 43);
    const compositeValid = validateCheckDigit(compositeData, compositeCheckDigit);

    return {
        documentType: docType,
        issuingCountry,
        surname,
        givenNames,
        passportNumber,
        passportNumberValid: passportValid,
        nationality,
        dateOfBirth: parseMRZDate(dobRaw),
        dateOfBirthValid: dobValid,
        sex: sex === 'M' ? 'M' : sex === 'F' ? 'F' : '',
        expiryDate: parseMRZDate(expiryRaw),
        expiryDateValid: expiryValid,
        personalNumber,
        compositeValid,
        raw: { line1, line2 }
    };
}

/**
 * Parse the visual information zone (VIZ) of the passport from full OCR text.
 * Extracts fields not present in MRZ: place of birth, date of issue, place of issue.
 */
function parseVisualZone(ocrText, knownDOB, knownExpiry) {
    const result = {
        placeOfBirth: '',
        dateOfIssue: '',
        placeOfIssue: ''
    };

    var lines = ocrText.split(/\n/).map(l => l.trim()).filter(l => l.length > 0);
    var upperText = ocrText.toUpperCase();

    console.log('[VIZ] Parsing', lines.length, 'lines');

    // Chinese passport provinces/cities in English
    var provinces = [
        'BEIJING','TIANJIN','HEBEI','SHANXI','INNER MONGOLIA',
        'LIAONING','JILIN','HEILONGJIANG','SHANGHAI','JIANGSU',
        'ZHEJIANG','ANHUI','FUJIAN','JIANGXI','SHANDONG','HENAN',
        'HUBEI','HUNAN','GUANGDONG','GUANGXI','HAINAN','CHONGQING',
        'SICHUAN','GUIZHOU','YUNNAN','TIBET','SHAANXI','GANSU',
        'QINGHAI','NINGXIA','XINJIANG','HONG KONG','MACAU','TAIWAN'
    ];

    // Helper: extract a date from a string (supports many formats)
    var monthMap = {JAN:'01',FEB:'02',MAR:'03',APR:'04',MAY:'05',JUN:'06',JUL:'07',AUG:'08',SEP:'09',OCT:'10',NOV:'11',DEC:'12'};
    function extractDate(text) {
        // DD [anything] MON [anything] YYYY — handles bilingual like "21 11月/NOV 2024"
        var m = text.match(/(\d{1,2})\b.*?(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b[^0-9]*?(\d{4})/i);
        if (m) return m[1].padStart(2, '0') + '/' + monthMap[m[2].toUpperCase()] + '/' + m[3];
        // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
        m = text.match(/(\d{1,2})\s*[\/.:\-]\s*(\d{1,2})\s*[\/.:\-]\s*(\d{4})/);
        if (m) return m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + m[3];
        return '';
    }

    // Helper: find a province name in a string
    function findProvince(text) {
        var upper = text.toUpperCase();
        for (var i = 0; i < provinces.length; i++) {
            if (upper.indexOf(provinces[i]) !== -1) return provinces[i];
        }
        return '';
    }

    // Helper: extract English place text from a line (strip Chinese chars, numbers, labels)
    function extractPlaceText(text) {
        var cleaned = text.replace(/[^A-Za-z\s&]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
        // Remove common label words
        cleaned = cleaned.replace(/\b(PLACE|OF|BIRTH|ISSUE|DATE|AUTHORITY|SEX|NATIONALITY|NAME|PASSPORT|TYPE|CODE|NO|EXPIRY|VALID|UNTIL)\b/gi, '').replace(/\s+/g, ' ').trim();
        return cleaned.length > 1 ? cleaned : '';
    }

    // === STRATEGY 1: Label-based extraction (best with Vision API) ===
    // Log all lines so we can debug what Vision API returns
    console.log('[VIZ] All lines:', lines);

    for (var i = 0; i < lines.length; i++) {
        var line = lines[i];

        // --- Date of Issue ---
        if (!result.dateOfIssue && (/date\s*of\s*issue/i.test(line) || /签发日期/.test(line) || /issue\s*date/i.test(line))) {
            console.log('[VIZ] Found date-of-issue label at line', i, ':', line);
            // Try same line first
            var d = extractDate(line);
            if (d) {
                result.dateOfIssue = d;
                console.log('[VIZ] Date of issue (label, same line):', d);
            } else {
                // Try next several lines (Vision API may break text across many lines)
                for (var j = i + 1; j < Math.min(i + 6, lines.length); j++) {
                    d = extractDate(lines[j]);
                    if (d) {
                        result.dateOfIssue = d;
                        console.log('[VIZ] Date of issue (label, line +' + (j - i) + '):', d);
                        break;
                    }
                }
            }
        }

        // --- Place of Birth ---
        if (!result.placeOfBirth && (/place\s*of\s*birth/i.test(line) || /出生地点/.test(line) || /birth\s*place/i.test(line))) {
            for (var j = i; j < Math.min(i + 5, lines.length); j++) {
                var prov = findProvince(lines[j]);
                if (prov) { result.placeOfBirth = prov; break; }
                if (j > i) {
                    var place = extractPlaceText(lines[j]);
                    if (place) { result.placeOfBirth = place; break; }
                }
            }
        }

        // --- Place of Issue / Authority ---
        if (!result.placeOfIssue && (/authority/i.test(line) || /签发机关/.test(line) || /签发地点/.test(line) || /place\s*of\s*issue/i.test(line) || /issued\s*by/i.test(line) || /issuing/i.test(line))) {
            console.log('[VIZ] Found authority/place-of-issue label at line', i, ':', line);
            for (var j = i; j < Math.min(i + 5, lines.length); j++) {
                var prov = findProvince(lines[j]);
                if (prov) { result.placeOfIssue = prov; break; }
                // Check for authority text (e.g. "MPS EXIT & ENTRY ADMINISTRATION GUANGDONG")
                if (/MPS|MINISTRY|EXIT.*ENTRY|ADMINISTRATION|BUREAU/i.test(lines[j])) {
                    result.placeOfIssue = lines[j].replace(/[^A-Za-z\s&]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
                    break;
                }
                if (j > i) {
                    var place = extractPlaceText(lines[j]);
                    if (place) { result.placeOfIssue = place; break; }
                }
            }
        }
    }

    // === STRATEGY 2: Province name search (fallback) ===
    if (!result.placeOfBirth || !result.placeOfIssue) {
        // Find ALL province occurrences with their positions
        var found = [];
        for (var p = 0; p < provinces.length; p++) {
            var searchFrom = 0;
            while (true) {
                var idx = upperText.indexOf(provinces[p], searchFrom);
                if (idx === -1) break;
                found.push({ name: provinces[p], index: idx });
                searchFrom = idx + provinces[p].length;
            }
        }
        found.sort(function(a, b) { return a.index - b.index; });
        console.log('[VIZ] Province occurrences:', found.map(f => f.name + '@' + f.index));

        if (found.length >= 1 && !result.placeOfBirth) {
            result.placeOfBirth = found[0].name;
        }
        if (found.length >= 2 && !result.placeOfIssue) {
            result.placeOfIssue = found[1].name;
        }
    }

    // === STRATEGY 3: Date elimination (fallback for date of issue) ===
    if (!result.dateOfIssue) {
        var allDates = [];
        // DD [anything] MON [anything] YYYY — handles bilingual like "21 11月/NOV 2024"
        var datePat = /(\d{1,2})\b.*?(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b[^0-9]*?(\d{4})/gi;
        var m;
        while ((m = datePat.exec(ocrText)) !== null) {
            allDates.push(m[1].padStart(2, '0') + '/' + monthMap[m[2].toUpperCase()] + '/' + m[3]);
        }
        // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
        var numPat = /(\d{1,2})\s*[\/.:\-]\s*(\d{1,2})\s*[\/.:\-]\s*(\d{4})/g;
        while ((m = numPat.exec(ocrText)) !== null) {
            var candidate = m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + m[3];
            if (allDates.indexOf(candidate) === -1) allDates.push(candidate);
        }

        console.log('[VIZ] All dates found:', allDates, 'Known DOB:', knownDOB, 'Known expiry:', knownExpiry);

        for (var d = 0; d < allDates.length; d++) {
            if (allDates[d] !== knownDOB && allDates[d] !== knownExpiry) {
                result.dateOfIssue = allDates[d];
                console.log('[VIZ] Date of issue (by elimination):', result.dateOfIssue);
                break;
            }
        }
    }

    console.log('[VIZ] Final result:', result);
    return result;
}

function cleanVIZValue(val) {
    // Remove common OCR artifacts and normalize
    return val.replace(/[|_]/g, '').replace(/\s+/g, ' ').trim();
}

function cleanVIZDate(val) {
    // Try to normalize date formats
    val = val.replace(/[|_]/g, '').trim();

    // Handle "DD MM/MON/YYYY" or "DD/MON/YYYY" format
    const monthNames = {JAN:'01',FEB:'02',MAR:'03',APR:'04',MAY:'05',JUN:'06',JUL:'07',AUG:'08',SEP:'09',OCT:'10',NOV:'11',DEC:'12'};
    let match = val.match(/(\d{1,2})\s*[\/ ]\s*(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\s*[\/ ]\s*(\d{4})/i);
    if (match) {
        return match[1].padStart(2, '0') + '/' + monthNames[match[2].toUpperCase()] + '/' + match[3];
    }

    // Handle DD/MM/YYYY
    match = val.match(/(\d{1,2})\s*[\/ ]\s*(\d{1,2})\s*[\/ ]\s*(\d{4})/);
    if (match) {
        return match[1].padStart(2, '0') + '/' + match[2].padStart(2, '0') + '/' + match[3];
    }

    return val;
}

// Export for use in other modules
window.MRZParser = {
    detectMRZ,
    parseTD3,
    parseVisualZone,
    calculateCheckDigit,
    validateCheckDigit,
    parseMRZDate,
    extractNames
};
