/* =========================================================
   BETTERRESULTS
   REPORT CARD GENERATOR
========================================================= */

"use strict";


/* =========================================================
   1. STORAGE CONFIGURATION
========================================================= */

const STORAGE = {
    academic: "betterResultsAcademicSetup",
    school: "betterResultsSchoolSetup",
    subjects: "betterResultsSubjects",
    preferredTemplate: "betterResultsPreferredReportTemplate",
    theme: "betterResultsReportTheme",

    cgpaGrading: "betterResultsCGPAGrading",
    cgpaCourses: "betterResultsCGPACourses",
    cgpaHistory: "betterResultsCGPAHistory"
};


/* =========================================================
   2. APPLICATION STATE
========================================================= */

const state = {
    template: "standard",

    student: null,
    students: [],

    school: {},
    academic: {},
    workspace: "",

    standardResult: null,

    cgpaCourses: [],
    cgpaHistory: [],

    grading: [],          /* CGPA grading system */
    schoolGrading: [],    /* grading found in school / academic setup, if any */

    theme: null,
    savedTheme: null
};


/* =========================================================
   3. GENERAL HELPERS
========================================================= */

function getStorage(key, fallback = null) {
    try {
        const value = localStorage.getItem(key);
        if (value === null) return fallback;
        return JSON.parse(value);
    } catch (error) {
        console.error("Storage error:", key, error);
        return fallback;
    }
}

function setStorage(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch (error) {
        console.error("Could not save data:", error);
        return false;
    }
}

function normaliseArray(value) {
    if (Array.isArray(value)) return value;
    if (value && typeof value === "object") return Object.values(value);
    return [];
}

function firstValue(...values) {
    return values.find(value =>
        value !== undefined && value !== null && value !== ""
    );
}

function numberValue(value, fallback = 0) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
}

/* Returns a number, or null when the value is missing / not numeric.
   Used for marks so that missing marks are never turned into zeros. */
function numOrNull(value) {
    if (value === undefined || value === null || value === "") return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

function formatNumber(value, decimals = 2) {
    const number = Number(value);
    if (value === null || value === undefined || value === "" || !Number.isFinite(number)) return "—";
    return number.toFixed(decimals);
}

/* Whole numbers without decimals, others with up to 1 decimal */
function formatMark(value) {
    const number = numOrNull(value);
    if (number === null) return "—";
    return Number.isInteger(number) ? String(number) : number.toFixed(1);
}

function safeText(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
    })[character]);
}

function setText(id, value, fallback = "—") {
    const element = document.getElementById(id);
    if (!element) return;

    element.textContent =
        value !== undefined && value !== null && value !== ""
            ? value
            : fallback;
}

function setImage(id, source) {
    const image = document.getElementById(id);
    if (!image) return;

    if (source) {
        image.src = source;
        image.hidden = false;
    } else {
        image.removeAttribute("src");
        image.hidden = true;
    }
}

function normKey(key) {
    return String(key).toLowerCase().replace(/[^a-z0-9]/g, "");
}

/* Case- and punctuation-insensitive field lookup (primitive values only) */
function field(object, aliases) {
    if (!object || typeof object !== "object") return undefined;

    for (const key of Object.keys(object)) {
        if (!aliases.includes(normKey(key))) continue;

        const value = object[key];

        if (value === undefined || value === null || value === "") continue;
        if (typeof value === "object") continue;

        return value;
    }

    return undefined;
}

function getStudentId(student) {
    return String(firstValue(
        student?.id, student?.studentId, student?.student_id,
        student?.admissionNumber, student?.admissionNo,
        student?.registrationNumber, ""
    ));
}

function getStudentName(student) {
    if (!student) return "Unknown Student";

    return firstValue(
        student.fullName, student.name, student.studentName,
        [student.firstName, student.middleName, student.lastName].filter(Boolean).join(" "),
        "Unknown Student"
    );
}

function getAdmissionNumber(student) {
    return firstValue(
        student?.admissionNumber, student?.admissionNo, student?.admission_number,
        student?.registrationNumber, student?.registrationNo,
        "Not provided"
    );
}

function getStudentPhoto(student) {
    return firstValue(
        student?.photo, student?.passport, student?.passportPhoto,
        student?.photoUrl, student?.image, ""
    );
}

function getGradeRemark(grade) {
    const item = state.grading.find(entry => entry.grade === String(grade));
    return item?.remark || "—";
}

function injectHiddenFix() {
    if (document.getElementById("hiddenFixStyle")) return;
    const style = document.createElement("style");
    style.id = "hiddenFixStyle";
    style.textContent = "[hidden]{display:none !important;}";
    document.head.appendChild(style);
}

/* Same workspace rule used by Registration and Marks Entry */
function makeWorkspaceKey(academic) {
    return [
        academic.session || "default-session",
        academic.term || "default-term",
        academic.className || "default-class"
    ].join("_").toLowerCase().replace(/[^a-z0-9_-]/g, "-");
}

function ordinal(n) {
    const mod100 = n % 100;
    if (mod100 >= 11 && mod100 <= 13) return n + "th";
    return n + ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th");
}


/* =========================================================
   4. WORKSPACE
========================================================= */

function loadWorkspace() {

    state.academic = getStorage(STORAGE.academic, {}) || {};

    const session = firstValue(state.academic.session, state.academic.academicSession, state.academic.currentSession, "");
    const term = firstValue(state.academic.term, state.academic.currentTerm, state.academic.semester, "");
    const className = firstValue(state.academic.className, state.academic.class, state.academic.currentClass, "");

    state.workspace = makeWorkspaceKey(state.academic);

    setText("session", session || "Not set");
    setText("term", term || "Not set");
    setText("className", className || "Not set");
}


/* =========================================================
   5. SCHOOL INFORMATION
========================================================= */

function loadSchoolInformation() {

    state.school = getStorage(STORAGE.school, {}) || {};

    const school = state.school;

    const name = firstValue(school.schoolName, school.name, school.institutionName, "SCHOOL NAME");
    const address = firstValue(school.address, school.schoolAddress, school.institutionAddress, "");

    const contact = [
        firstValue(school.phone, school.phoneNumber, school.contact),
        school.email,
        school.website
    ].filter(Boolean).join("  |  ");

    const logo = firstValue(school.logo, school.schoolLogo, school.logoUrl, school.institutionLogo, "");
    const stamp = firstValue(school.stamp, school.schoolStamp, "");

    setText("standardSchoolName", name);
    setText("standardSchoolAddress", address, "");
    setText("standardSchoolContact", contact, "");

    setText("cgpaInstitutionName", name);
    setText("cgpaInstitutionAddress", address, "");
    setText("cgpaInstitutionContact", contact, "");

    setImage("standardSchoolLogo", logo);
    setImage("cgpaInstitutionLogo", logo);
    setImage("standardSchoolStamp", stamp);
    setImage("cgpaInstitutionStamp", stamp);

    setImage("classMasterSignature", firstValue(school.classTeacherSignature, school.teacherSignature, ""));
    setImage("headmasterSignature", firstValue(school.headmasterSignature, school.principalSignature, ""));
    setImage("cgpaAdviserSignature", firstValue(school.adviserSignature, ""));
    setImage("registrarSignature", firstValue(school.registrarSignature, ""));

    state.schoolGrading = findSchoolGrading();
}


/* Looks for a grading scale saved with the school or academic setup.
   Only used when a saved mark has no grade of its own. */
function findSchoolGrading() {

    const names = ["grading", "gradingsystem", "grades", "gradeboundaries", "gradingscale", "gradescale"];

    for (const source of [state.school, state.academic]) {

        if (!source || typeof source !== "object") continue;

        for (const key of Object.keys(source)) {

            if (!names.includes(normKey(key))) continue;

            const list = normaliseArray(source[key]).map(item => ({
                grade: firstValue(item?.grade, item?.letter, item?.name),
                min: numOrNull(firstValue(item?.min, item?.from, item?.lower, item?.minimum)),
                max: numOrNull(firstValue(item?.max, item?.to, item?.upper, item?.maximum)),
                remark: firstValue(item?.remark, item?.comment, item?.description, "")
            })).filter(item => item.grade && item.min !== null && item.max !== null);

            if (list.length) return list;
        }
    }

    return [];
}

function gradeFromSchoolScale(score) {
    const number = numOrNull(score);
    if (number === null || !state.schoolGrading.length) return null;

    return state.schoolGrading.find(item => number >= item.min && number <= item.max) || null;
}


/* =========================================================
   6. LOAD STUDENTS
========================================================= */

function loadStudents() {

    let students = normaliseArray(getStorage(`betterResultsStudents_${state.workspace}`, []));

    if (!students.length) {
        students = normaliseArray(getStorage("betterResultsStudents", []));
    }

    if (!students.length) {
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key || !/student/i.test(key)) continue;
            if (/processed|cgpa|result|mark|score/i.test(key)) continue;

            const list = normaliseArray(getStorage(key, []));
            if (list.length && typeof list[0] === "object") {
                students = students.concat(list);
            }
        }
    }

    state.students = students.filter(student => student && typeof student === "object");
}


/* =========================================================
   7. DEFAULT GRADING SYSTEMS (CGPA)
========================================================= */

const DEFAULT_GRADING = {
    5: [
        { grade: "A", min: 70, max: 100, point: 5, remark: "Excellent" },
        { grade: "B", min: 60, max: 69, point: 4, remark: "Very Good" },
        { grade: "C", min: 50, max: 59, point: 3, remark: "Good" },
        { grade: "D", min: 45, max: 49, point: 2, remark: "Fair" },
        { grade: "E", min: 40, max: 44, point: 1, remark: "Pass" },
        { grade: "F", min: 0, max: 39, point: 0, remark: "Fail" }
    ],
    4: [
        { grade: "A", min: 70, max: 100, point: 4, remark: "Excellent" },
        { grade: "B", min: 60, max: 69, point: 3, remark: "Very Good" },
        { grade: "C", min: 50, max: 59, point: 2, remark: "Good" },
        { grade: "D", min: 45, max: 49, point: 1, remark: "Pass" },
        { grade: "F", min: 0, max: 44, point: 0, remark: "Fail" }
    ]
};

function loadGradingSystem() {

    const saved = getStorage(STORAGE.cgpaGrading, null);

    state.grading = Array.isArray(saved) && saved.length
        ? saved
        : DEFAULT_GRADING[5].map(item => ({ ...item }));

    renderGradingTable();
}

function getGrade(score) {

    const number = Number(score);

    if (!Number.isFinite(number) || number < 0 || number > 100) return null;

    return state.grading.find(item =>
        number >= Number(item.min) && number <= Number(item.max)
    ) || null;
}


/* =========================================================
   8. NAVIGATION
========================================================= */

function showScreen(screenId) {

    ["templateScreen", "studentScreen", "previewScreen", "emptyState"].forEach(id => {
        const element = document.getElementById(id);
        if (element) element.hidden = id !== screenId;
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
}

function selectTemplate(template) {

    loadWorkspace();
    loadSchoolInformation();
    loadStudents();

    state.template = template === "cgpa" ? "cgpa" : "standard";
    setStorage(STORAGE.preferredTemplate, state.template);

    showScreen("studentScreen");

    const search = document.getElementById("studentSearch");

    if (search) {
        search.value = "";
        search.focus();
    }

    clearStudentSelection();

    if (!state.students.length) {
        const message = document.getElementById("studentSelectionMessage");
        if (message) {
            message.textContent =
                "No registered students were found. Register students first, then try again.";
        }
    }
}

function restorePreferredTemplate() {
    const preferred = getStorage(STORAGE.preferredTemplate, "standard");
    state.template = preferred === "cgpa" ? "cgpa" : "standard";
}


/* =========================================================
   9. STUDENT SEARCH AND SELECTION
========================================================= */

function searchStudents(query) {

    const search = String(query || "").trim().toLowerCase();

    if (!search) return [];

    return state.students.filter(student => {
        const name = String(getStudentName(student)).toLowerCase();
        const admission = String(getAdmissionNumber(student)).toLowerCase();
        return name.includes(search) || admission.includes(search);
    }).slice(0, 10);
}

function renderStudentSuggestions(query) {

    const container = document.getElementById("studentSuggestions");

    if (!container) return;

    const results = searchStudents(query);

    if (!String(query || "").trim() || results.length === 0) {
        container.innerHTML = "";
        container._searchResults = [];
        container.hidden = true;
        return;
    }

    container.innerHTML = results.map((student, index) => `
        <button type="button" data-student-index="${index}">
            <strong>${safeText(getStudentName(student))}</strong>
            <small>${safeText(getAdmissionNumber(student))}</small>
        </button>
    `).join("");

    container._searchResults = results;
    container.hidden = false;
}

function selectStudent(student) {

    state.student = student;

    const selected = document.getElementById("selectedStudent");
    if (selected) selected.hidden = false;

    setText("selectedStudentName", getStudentName(student));
    setText("selectedStudentAdmission", getAdmissionNumber(student));
    setText("selectedStudentClass", firstValue(student.className, student.class, state.academic.className, "Class not provided"));
    setText("studentAvatar", String(getStudentName(student)).charAt(0).toUpperCase());

    const message = document.getElementById("studentSelectionMessage");
    if (message) message.textContent = "Student selected successfully.";

    const button = document.getElementById("generatePreview");
    if (button) button.disabled = false;

    const suggestions = document.getElementById("studentSuggestions");
    if (suggestions) {
        suggestions.hidden = true;
        suggestions.innerHTML = "";
    }
}

function clearStudentSelection() {

    state.student = null;

    const selected = document.getElementById("selectedStudent");
    if (selected) selected.hidden = true;

    const button = document.getElementById("generatePreview");
    if (button) button.disabled = true;

    const message = document.getElementById("studentSelectionMessage");
    if (message) message.textContent = "Select a student to continue.";
}


/* =========================================================
   10. SAVED MARKS (source of truth for CA and Exam)

   Every saved mark is read from the marks-entry storage with
   a shape-tolerant reader, and CA / Exam are never replaced
   by zeros.
========================================================= */

const CA1_ALIASES = ["ca1", "firstca", "cat1", "test1", "firstassessment", "ca01"];
const CA2_ALIASES = ["ca2", "secondca", "cat2", "test2", "secondassessment", "ca02"];
const CA_ALIASES = ["ca", "catotal", "totalca", "continuousassessment", "continuousassessmenttotal", "assessment", "assessmenttotal"];
const EXAM_ALIASES = ["exam", "examscore", "examination", "examinationscore", "exammark", "exammarks", "examtotal"];
const TOTAL_ALIASES = ["total", "totalscore", "obtained", "marksobtained", "subjecttotal"];
const PERCENT_ALIASES = ["percentage", "percent", "score"];
const MARK_KEYS = [...CA1_ALIASES, ...CA2_ALIASES, ...CA_ALIASES, ...EXAM_ALIASES, ...TOTAL_ALIASES];

function looksLikeMark(node) {

    if (!node || typeof node !== "object" || Array.isArray(node)) return false;

    if (node.scores && typeof node.scores === "object" && !Array.isArray(node.scores)) return true;

    return Object.keys(node).some(key => {
        const value = node[key];
        return MARK_KEYS.includes(normKey(key)) &&
            value !== null && typeof value !== "object";
    });
}

function collectMarkRecords(node, path, out) {

    if (Array.isArray(node)) {
        node.forEach(item => collectMarkRecords(item, path, out));
        return;
    }

    if (!node || typeof node !== "object") return;

    if (looksLikeMark(node)) {
        out.push({ record: node, path });
        return;
    }

    Object.keys(node).forEach(key => collectMarkRecords(node[key], path.concat(key), out));
}

function lookupSubjectName(subjectId) {

    if (subjectId === undefined || subjectId === null || subjectId === "") return "";

    const list = normaliseArray(getStorage(STORAGE.subjects, []));

    const match = list.find(item => item && typeof item === "object" &&
        String(firstValue(item.id, item.subjectId, item.code, "")) === String(subjectId));

    return match ? String(firstValue(match.subjectName, match.name, match.title, "")) : "";
}

function findMarksStorageKeys() {

    const exact = `betterResultsMarks_${state.workspace}`;

    if (localStorage.getItem(exact) !== null) return { keys: [exact], exact: true };

    const loose = [];

    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && /marks/i.test(key) && !/processed/i.test(key) &&
            key.toLowerCase().includes(state.workspace)) {
            loose.push(key);
        }
    }

    return { keys: loose, exact: false };
}

function listMarksKeysForDiagnostics() {

    const keys = [];

    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && /marks/i.test(key)) keys.push(key);
    }

    return keys;
}

function normaliseMarkEntry(item) {

    const record = item.record;
    const scores = record.scores && typeof record.scores === "object" ? record.scores : record;

    const pick = aliases => numOrNull(firstValue(field(scores, aliases), field(record, aliases)));

    const studentId = firstValue(
        record.studentId, record.student_id, record.student?.id,
        item.path.length >= 2 ? item.path[0] : undefined,
        ""
    );

    const subjectId = firstValue(
        record.subjectId, record.subject_id, record.subject?.id,
        item.path.length >= 1 ? item.path[item.path.length - 1] : undefined,
        ""
    );

    const subjectName = firstValue(
        record.subjectName,
        typeof record.subject === "string" ? record.subject : undefined,
        record.subject?.name,
        record.name,
        lookupSubjectName(subjectId),
        ""
    );

    const ca1 = pick(CA1_ALIASES);
    const ca2 = pick(CA2_ALIASES);
    const caOnly = pick(CA_ALIASES);
    const exam = pick(EXAM_ALIASES);

    let ca = caOnly;
    if (ca === null && (ca1 !== null || ca2 !== null)) ca = (ca1 ?? 0) + (ca2 ?? 0);

    let total = pick(TOTAL_ALIASES);
    if (total === null && (ca !== null || exam !== null)) total = (ca ?? 0) + (exam ?? 0);

    return {
        studentId: String(studentId),
        admissionNumber: String(firstValue(record.admissionNumber, record.admissionNo, record.registrationNumber, "")),
        studentName: String(firstValue(record.studentName, record.name && record.subjectName ? record.name : "", "")),
        subjectId: String(subjectId),
        subjectName: String(subjectName || "Subject"),
        ca1, ca2, ca, exam, total,
        percentage: numOrNull(field(record, PERCENT_ALIASES)),
        grade: firstValue(record.grade, record.letterGrade, scores.grade, ""),
        remark: firstValue(record.remark, record.remarks, scores.remark, "")
    };
}

function loadMarkEntries() {

    const { keys, exact } = findMarksStorageKeys();

    const found = [];

    keys.forEach(key => collectMarkRecords(getStorage(key, null), [], found));

    const unique = new Map();

    found.map(normaliseMarkEntry).forEach(entry => {
        if (!entry.studentId && !entry.admissionNumber) return;
        unique.set(`${entry.studentId || entry.admissionNumber}__${entry.subjectId || entry.subjectName}`, entry);
    });

    return { entries: Array.from(unique.values()), keys, exact };
}

function marksBelongToStudent(entry, student) {

    const id = getStudentId(student);
    const admission = String(getAdmissionNumber(student));

    return (id && entry.studentId === id) ||
        (admission !== "Not provided" && entry.admissionNumber && entry.admissionNumber === admission) ||
        (admission !== "Not provided" && entry.studentId === admission);
}

/* One CA or two CAs: setup first, saved data can only add to it
   (so saved CA 2 marks are never hidden). */
function detectCAMode(entries) {

    let configured = 0;

    for (const source of [state.academic, state.school]) {

        const raw = field(source, ["cacount", "numberofca", "numberofcas", "noofca", "caslots", "caassessments", "camode", "assessmenttype", "casystem", "numberofassessments"]);

        if (raw === undefined) continue;

        const text = String(raw).toLowerCase();

        if (/two|2/.test(text)) { configured = 2; break; }
        if (/one|single|1/.test(text)) { configured = 1; break; }
    }

    const inferred = entries.some(entry => entry.ca2 !== null) ? 2 : 1;

    return Math.max(configured || 1, inferred);
}

/* Builds one result per student, with position and class average */
function buildResultsFromMarks(entries) {

    const byStudent = new Map();

    entries.forEach(entry => {

        const key = entry.studentId || entry.admissionNumber;

        if (!byStudent.has(key)) {
            byStudent.set(key, {
                studentId: entry.studentId,
                admissionNumber: entry.admissionNumber,
                subjects: []
            });
        }

        byStudent.get(key).subjects.push(entry);
    });

    const list = Array.from(byStudent.values());

    list.forEach(item => {

        const done = item.subjects.filter(subject => subject.total !== null);

        item.aggregate = done.reduce((sum, subject) => sum + subject.total, 0);

        item.average = done.length
            ? done.reduce((sum, subject) => sum + numberValue(firstValue(subject.percentage, subject.total)), 0) / done.length
            : 0;
    });

    list.forEach(item => {
        item.rank = 1 + list.filter(other => other.aggregate > item.aggregate).length;
        item.position = ordinal(item.rank);
    });

    const classAverage = list.length
        ? list.reduce((sum, item) => sum + item.average, 0) / list.length
        : null;

    list.forEach(item => { item.classAverage = classAverage; item.classSize = list.length; });

    return list;
}


/* =========================================================
   11. PROCESSED RESULT RECORD (comments, position, extras)
========================================================= */

function extractRecords(processed) {

    if (!processed) return [];
    if (Array.isArray(processed)) return processed;
    if (Array.isArray(processed.results)) return processed.results;
    if (Array.isArray(processed.students)) return processed.students;
    if (Array.isArray(processed.studentResults)) return processed.studentResults;

    if (typeof processed === "object") {
        const values = Object.values(processed);
        if (values.length && values.every(v => v && typeof v === "object")) return values;
    }

    return [];
}

function getProcessedResults() {

    const exact = getStorage(`betterResultsProcessed_${state.workspace}`, null);

    if (extractRecords(exact).length) return exact;

    let merged = [];

    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !/processed|broadsheet/i.test(key)) continue;
        merged = merged.concat(extractRecords(getStorage(key, null)));
    }

    return merged.length ? merged : null;
}

function matchesStudent(record, student) {

    if (!record || typeof record !== "object") return false;

    const studentId = getStudentId(student);
    const admission = String(getAdmissionNumber(student));

    const recordId = String(firstValue(record.studentId, record.student_id, record.id, ""));
    const recordAdmission = String(firstValue(record.admissionNumber, record.admissionNo, record.registrationNumber, ""));

    return (studentId && recordId === studentId) || (admission && recordAdmission === admission);
}

function getStudentResultFromProcessedData(student) {

    const processed = getProcessedResults();

    if (!processed) return null;

    return extractRecords(processed).find(record => matchesStudent(record, student)) || null;
}

function getProcessedSubjects(processedRecord) {

    if (!processedRecord) return [];

    const list = normaliseArray(firstValue(
        processedRecord.subjects, processedRecord.subjectResults, processedRecord.results, []
    ));

    return list.filter(item => item && typeof item === "object").map(subject => {

        const ca1 = numOrNull(field(subject, CA1_ALIASES));
        const ca2 = numOrNull(field(subject, CA2_ALIASES));
        let ca = numOrNull(field(subject, CA_ALIASES));
        if (ca === null && (ca1 !== null || ca2 !== null)) ca = (ca1 ?? 0) + (ca2 ?? 0);

        const exam = numOrNull(field(subject, EXAM_ALIASES));

        let total = numOrNull(field(subject, TOTAL_ALIASES));
        if (total === null && (ca !== null || exam !== null)) total = (ca ?? 0) + (exam ?? 0);

        return {
            subjectName: String(firstValue(subject.subjectName, subject.name, subject.title, subject.subject, "Subject")),
            ca1, ca2, ca, exam, total,
            percentage: numOrNull(field(subject, PERCENT_ALIASES)),
            grade: firstValue(subject.grade, subject.letterGrade, ""),
            remark: firstValue(subject.remark, subject.remarks, "")
        };
    });
}


/* =========================================================
   12. STANDARD REPORT GENERATION
========================================================= */

function gatherStandardData(student) {

    const marks = loadMarkEntries();

    const results = buildResultsFromMarks(marks.entries);

    const mine = results.find(item =>
        item.subjects.some(subject => marksBelongToStudent(subject, student))
    ) || null;

    const processed = getStudentResultFromProcessedData(student);

    let subjects = mine ? mine.subjects : [];
    let source = "marks";

    /* Fallback: processed result with real CA / exam fields */
    if (!subjects.length) {
        subjects = getProcessedSubjects(processed);
        source = "processed";
    }

    return { marks, mine, processed, subjects, source };
}

function generateStandardReport() {

    const student = state.student;

    const data = gatherStandardData(student);

    if (!data.subjects.length) {

        let message = "No saved marks were found for this student in the current session, term and class.";

        if (!data.marks.keys.length) {
            const others = listMarksKeysForDiagnostics();
            message += others.length
                ? `\nMarks exist under a different session, term or class (${others.length} saved set${others.length > 1 ? "s" : ""} found). Check the Academic Session, Term and Class shown at the top of this page.`
                : "\nNo marks have been saved on this device yet. Enter and save marks first.";
        } else {
            message += "\nEnter this student's CA and examination marks, save them, then try again.";
        }

        showValidation(message);

        return false;
    }

    state.standardResult = data.processed || {};

    const caMode = detectCAMode(data.subjects);

    renderStandardStudentDetails(data);

    renderStandardSubjects(data.subjects, caMode);

    renderStandardSummary(data);

    renderStandardComments(data.processed || {});

    renderStandardAdditionalInformation();

    renderGradingKey();

    document.getElementById("standardReport").hidden = false;
    document.getElementById("cgpaReport").hidden = true;

    return true;
}

function renderStandardStudentDetails(data) {

    const student = state.student;

    const session = firstValue(state.academic.session, state.academic.academicSession, "—");
    const term = firstValue(state.academic.term, state.academic.currentTerm, "—");
    const className = firstValue(student.className, student.class, state.academic.className, "—");

    const registered = state.students.length;
    const withMarks = data.mine ? data.mine.classSize : 0;
    const classSize = firstValue(data.processed?.classSize, data.processed?.numberInClass, Math.max(registered, withMarks) || undefined, "—");

    setText("standardReportSession", session);
    setText("standardSession", session);
    setText("standardTerm", term);
    setText("standardTermInfo", term);
    setText("standardClass", className);
    setText("standardStudentName", getStudentName(student));
    setText("standardAdmission", getAdmissionNumber(student));
    setText("standardClassSize", classSize);

    setImage("standardStudentPhoto", getStudentPhoto(student));
}


/* Table header and rows follow the one-CA / two-CA setup */
function renderStandardSubjects(subjects, caMode) {

    const head = document.getElementById("standardSubjectHead");
    const body = document.getElementById("standardSubjectRows");

    if (!head || !body) return;

    const hasSplit = subjects.some(subject => subject.ca1 !== null || subject.ca2 !== null);
    const showCA2 = hasSplit && (caMode === 2 || subjects.some(subject => subject.ca2 !== null));

    const caColumns = [];

    if (hasSplit) {
        caColumns.push({ label: showCA2 ? "CA 1" : "CA", get: subject => subject.ca1 });
        if (showCA2) caColumns.push({ label: "CA 2", get: subject => subject.ca2 });
    } else {
        caColumns.push({ label: "CA", get: subject => subject.ca });
    }

    head.innerHTML = `
        <tr>
            <th style="width:6%">SN</th>
            <th class="subject">SUBJECT</th>
            ${caColumns.map(column => `<th style="width:8%">${column.label}</th>`).join("")}
            <th style="width:11%">EXAMINATION</th>
            <th style="width:8%">TOTAL</th>
            <th style="width:8%">GRADE</th>
            <th class="remark" style="width:18%">REMARK</th>
        </tr>
    `;

    const cell = (value, extra = "") => {
        const text = formatMark(value);
        return `<td class="${extra}${text === "—" ? " empty" : ""}">${text}</td>`;
    };

    body.innerHTML = subjects.map((subject, index) => {

        const score = firstValue(subject.percentage, subject.total);

        let grade = subject.grade;
        let remark = subject.remark;

        if (!grade) {
            const found = gradeFromSchoolScale(score);
            if (found) {
                grade = found.grade;
                if (!remark) remark = found.remark;
            }
        }

        return `
            <tr>
                <td>${index + 1}</td>
                <td class="subject">${safeText(subject.subjectName)}</td>
                ${caColumns.map(column => cell(column.get(subject))).join("")}
                ${cell(subject.exam)}
                ${cell(subject.total, "total")}
                <td class="grade">${safeText(grade || "—")}</td>
                <td class="remark">${safeText(remark || "—")}</td>
            </tr>
        `;
    }).join("");
}

function renderStandardSummary(data) {

    const subjects = data.subjects;
    const processed = data.processed || {};
    const mine = data.mine;

    const totals = subjects.map(subject => subject.total).filter(total => total !== null);

    const calculatedAggregate = totals.reduce((sum, score) => sum + score, 0);

    const calculatedAverage = totals.length
        ? subjects.filter(s => s.total !== null)
            .reduce((sum, s) => sum + numberValue(firstValue(s.percentage, s.total)), 0) / totals.length
        : null;

    const aggregate = firstValue(processed.aggregate, processed.totalAggregate, processed.totalScore, mine?.aggregate, calculatedAggregate);
    const average = firstValue(processed.average, processed.averageScore, mine?.average, calculatedAverage);
    const position = firstValue(processed.position, processed.overallPosition, processed.rank, mine?.position, "—");
    const classAverage = firstValue(processed.classAverage, mine?.classAverage);

    setText("standardAggregate", totals.length ? formatNumber(aggregate, Number.isInteger(Number(aggregate)) ? 0 : 1) : "—");
    setText("standardAverage", formatNumber(average));
    setText("standardPosition", position);
    setText("standardPositionBox", position);
    setText("standardSubjectCount", subjects.length);
    setText("standardClassAverage", formatNumber(classAverage));
}

function renderStandardComments(result) {

    const student = state.student || {};

    const teacher = firstValue(
        result.classTeacherComment, result.classMasterComment, result.teacherComment, result.teacherRemark,
        student.classTeacherComment, student.teacherComment, ""
    );

    const principal = firstValue(
        result.headmasterComment, result.principalComment, result.headTeacherComment,
        student.principalComment, student.headmasterComment, ""
    );

    [["classMasterComment", teacher], ["headmasterComment", principal]].forEach(([id, text]) => {
        const box = document.getElementById(id);
        if (!box) return;
        box.textContent = text || "";
        box.classList.toggle("has-text", Boolean(text));
    });

    setText("nextResumptionDate", firstValue(result.nextResumptionDate, state.academic.nextResumptionDate, state.academic.nextTermBegins, "—"));
}

function renderStandardAdditionalInformation() {

    const student = state.student;
    const attendance = student.attendance || {};
    const result = state.standardResult || {};

    const schoolDays = firstValue(attendance.schoolDays, result.schoolDays, "—");
    const present = firstValue(attendance.daysPresent, result.daysPresent, "—");

    let absent = firstValue(attendance.daysAbsent, result.daysAbsent, "—");

    if (absent === "—" && Number.isFinite(Number(schoolDays)) && Number.isFinite(Number(present)) &&
        schoolDays !== "—" && present !== "—") {
        absent = Number(schoolDays) - Number(present);
    }

    setText("standardSchoolDays", schoolDays);
    setText("standardDaysPresent", present);
    setText("standardDaysAbsent", absent);

    let percentage = "—";

    if (schoolDays !== "—" && present !== "—" && Number(schoolDays) > 0 && Number.isFinite(Number(present))) {
        percentage = ((Number(present) / Number(schoolDays)) * 100).toFixed(1) + "%";
    }

    setText("standardAttendance", firstValue(attendance.percentage, percentage));
    setText("standardConduct", firstValue(student.conduct, attendance.conduct, result.conduct, "—"));
}

function renderGradingKey() {

    const key = document.getElementById("standardGradingKey");

    if (!key) return;

    if (!state.schoolGrading.length) {
        key.hidden = true;
        return;
    }

    key.textContent = "Grading key:  " + state.schoolGrading
        .map(item => `${item.grade} ${item.min}–${item.max}${item.remark ? " " + item.remark : ""}`)
        .join("   •   ");

    key.hidden = false;
}


/* =========================================================
   13. VALIDATION MESSAGES
========================================================= */

function showValidation(message) {
    const box = document.getElementById("reportValidation");
    if (box) box.textContent = message;
}

function clearValidation() {
    const box = document.getElementById("reportValidation");
    if (box) box.textContent = "";
}


/* =========================================================
   14. CGPA DATA RETRIEVAL
========================================================= */

function normaliseCourse(course) {

    return {
        code: firstValue(course.courseCode, course.code, course.course, "—"),
        title: firstValue(course.courseTitle, course.title, course.name, course.courseName, course.subjectName, "—"),
        unit: numberValue(firstValue(course.creditUnit, course.creditUnits, course.unit, course.units, course.credit, 0)) || 1,
        score: numberValue(firstValue(course.score, course.total, course.totalScore, 0), 0)
    };
}

function getStudentCourses(student, result) {

    if (result) {
        const list = normaliseArray(firstValue(result.courses, result.courseResults, result.subjects, result.subjectResults, null));
        if (list.length) return list.map(normaliseCourse);
    }

    const stored = getStorage(STORAGE.cgpaCourses, null);

    if (!stored) return [];

    let records = [];

    if (Array.isArray(stored)) {
        records = stored;
    } else if (typeof stored === "object") {
        const scoped = stored[state.workspace];
        records = scoped ? normaliseArray(scoped) : normaliseArray(stored);
    }

    for (const record of records) {
        if (matchesStudent(record, student) && Array.isArray(record.courses)) {
            return record.courses.map(normaliseCourse);
        }
    }

    return records
        .filter(record => record && (record.courseCode || record.code) && matchesStudent(record, student))
        .map(normaliseCourse);
}

function getPreviousCGPARecords(student) {

    const history = normaliseArray(getStorage(STORAGE.cgpaHistory, []));

    state.cgpaHistory = history;

    return history.filter(record =>
        matchesStudent(record, student) && record.workspace !== state.workspace
    );
}

function getMaxGradePoint() {
    return Math.max(1, ...state.grading.map(item => numberValue(item.point, 0)));
}

function getAcademicStanding(cgpa) {

    const ratio = cgpa / getMaxGradePoint();

    if (ratio >= 0.9) return ["First Class", "Outstanding academic performance."];
    if (ratio >= 0.7) return ["Second Class Upper", "Very good academic performance."];
    if (ratio >= 0.48) return ["Second Class Lower", "Good academic performance."];
    if (ratio >= 0.3) return ["Third Class", "Fair academic performance."];
    if (ratio >= 0.2) return ["Pass", "Satisfactory academic performance."];

    return ["Fail", "Academic performance requires urgent improvement."];
}


/* =========================================================
   15. CGPA REPORT GENERATION
========================================================= */

function generateCGPAReport() {

    const student = state.student;

    const result = getStudentResultFromProcessedData(student);

    let courses = getStudentCourses(student, result);

    /* If nothing was saved for CGPA, use the saved subject totals */
    if (!courses.length) {
        const data = gatherStandardData(student);
        courses = data.subjects
            .filter(subject => subject.total !== null)
            .map(subject => normaliseCourse({ title: subject.subjectName, score: firstValue(subject.percentage, subject.total) }));
    }

    if (!courses.length) {
        showValidation("No course records were found for this student. Please enter and save the student's marks first.");
        return false;
    }

    state.cgpaCourses = courses;

    if (!state.grading.length) {
        showValidation("No grading system is configured. Please configure the grading system.");
        return false;
    }

    const session = firstValue(state.academic.session, state.academic.academicSession, "—");
    const semester = firstValue(state.academic.term, state.academic.semester, state.academic.currentTerm, "—");
    const department = firstValue(student.department, state.academic.department, "—");
    const programme = firstValue(student.programme, student.program, state.academic.programme, "—");
    const level = firstValue(student.level, student.className, student.class, state.academic.className, "—");

    setText("cgpaReportSession", session);
    setText("cgpaSemester", semester);
    setText("cgpaDepartment", department);
    setText("cgpaProgramme", programme);
    setText("cgpaLevel", level);

    setText("cgpaStudentName", getStudentName(student));
    setText("cgpaRegistrationNumber", getAdmissionNumber(student));
    setText("cgpaStudentDepartment", department);
    setText("cgpaStudentLevel", level);
    setText("cgpaStudentSession", session);

    let totalUnits = 0;
    let totalQualityPoints = 0;

    const rows = courses.map((course, index) => {

        const grade = getGrade(course.score);
        const point = grade ? numberValue(grade.point) : 0;
        const quality = point * course.unit;

        totalUnits += course.unit;
        totalQualityPoints += quality;

        return `
            <tr>
                <td>${index + 1}</td>
                <td>${safeText(course.code)}</td>
                <td>${safeText(course.title)}</td>
                <td>${formatNumber(course.unit, 0)}</td>
                <td>${formatNumber(course.score, 0)}</td>
                <td>${grade ? safeText(grade.grade) : "—"}</td>
                <td>${formatNumber(point, 1)}</td>
                <td>${formatNumber(quality, 1)}</td>
            </tr>
        `;
    });

    const body = document.getElementById("cgpaCourseRows");
    if (body) body.innerHTML = rows.join("");

    const gpa = totalUnits > 0 ? totalQualityPoints / totalUnits : NaN;

    const previous = getPreviousCGPARecords(student);

    let previousUnits = 0;
    let previousQuality = 0;

    previous.forEach(record => {
        previousUnits += numberValue(firstValue(record.totalCreditUnits, record.creditUnits, 0));
        previousQuality += numberValue(firstValue(record.totalQualityPoints, record.qualityPoints, 0));
    });

    const cumulativeUnits = previousUnits + totalUnits;

    const cgpa = cumulativeUnits > 0
        ? (previousQuality + totalQualityPoints) / cumulativeUnits
        : NaN;

    setText("totalCreditUnits", formatNumber(totalUnits, 0));
    setText("totalQualityPoints", formatNumber(totalQualityPoints, 1));
    setText("semesterGPA", formatNumber(gpa));
    setText("cumulativeGPA", formatNumber(cgpa));

    const availability = document.getElementById("cgpaAvailabilityMessage");

    if (availability) {
        availability.textContent = previous.length
            ? ""
            : "No previous semester records were found, so the cumulative GPA equals the semester GPA.";
    }

    if (Number.isFinite(cgpa)) {
        const [standing, remark] = getAcademicStanding(cgpa);
        setText("academicStanding", standing);
        setText("academicStandingRemark", remark);
    } else {
        setText("academicStanding", "—");
        setText("academicStandingRemark", "Academic standing unavailable.");
    }

    const comment = firstValue(result?.academicAdviserComment, result?.adviserComment, student.academicAdviserComment, "");
    const commentBox = document.getElementById("academicAdviserComment");

    if (commentBox) {
        commentBox.textContent = comment || "";
        commentBox.classList.toggle("has-text", Boolean(comment));
    }

    renderGradingTable();

    document.getElementById("cgpaReport").hidden = false;
    document.getElementById("standardReport").hidden = true;

    return true;
}

function renderGradingTable() {

    const container = document.getElementById("gradingRows");

    if (!container) return;

    container.innerHTML = state.grading.map(item => `
        <tr>
            <td>${safeText(item.grade)}</td>
            <td>${safeText(item.min)} - ${safeText(item.max)}</td>
            <td>${safeText(item.point)}</td>
            <td>${safeText(item.remark)}</td>
        </tr>
    `).join("");
}


/* =========================================================
   16. GRADING MODAL
========================================================= */

function renderGradingEditor(grading) {
    const container = document.getElementById("gradingEditorRows");
    if (!container) return;
    container.innerHTML = "";
    grading.forEach(item => addGradingEditorRow(item));
}

function addGradingEditorRow(item = {}) {

    const container = document.getElementById("gradingEditorRows");

    if (!container) return;

    const row = document.createElement("tr");

    row.innerHTML = `
        <td><input type="text" data-field="grade" value="${safeText(item.grade ?? "")}" aria-label="Grade"></td>
        <td><input type="number" data-field="min" min="0" max="100" value="${safeText(item.min ?? "")}" aria-label="Minimum score"></td>
        <td><input type="number" data-field="max" min="0" max="100" value="${safeText(item.max ?? "")}" aria-label="Maximum score"></td>
        <td><input type="number" data-field="point" step="0.1" min="0" value="${safeText(item.point ?? "")}" aria-label="Grade point"></td>
        <td><input type="text" data-field="remark" value="${safeText(item.remark ?? "")}" aria-label="Remark"></td>
        <td><button type="button" class="modal-close remove-grade-row" aria-label="Remove grade">×</button></td>
    `;

    container.appendChild(row);
}

function setGradingMessage(message) {
    const box = document.getElementById("gradingMessage");
    if (box) box.textContent = message;
}

function openGradingModal() {

    const modal = document.getElementById("gradingModal");

    if (!modal) return;

    renderGradingEditor(state.grading);

    const scale = document.getElementById("gradingScale");

    if (scale) {
        const maxPoint = getMaxGradePoint();
        scale.value =
            (maxPoint === 5 && state.grading.length === 6) ? "5" :
            (maxPoint === 4 && state.grading.length === 5) ? "4" :
            "custom";
    }

    setGradingMessage("");

    modal.hidden = false;
}

function closeGradingModal() {
    const modal = document.getElementById("gradingModal");
    if (modal) modal.hidden = true;
}

function readGradingEditor() {

    const rows = document.querySelectorAll("#gradingEditorRows tr");

    const grading = [];

    for (const row of rows) {

        const read = name => row.querySelector(`[data-field="${name}"]`)?.value.trim() ?? "";

        const grade = read("grade");
        const min = read("min");
        const max = read("max");
        const point = read("point");

        if (!grade) return { error: "Every row needs a grade letter." };

        if (min === "" || max === "" || point === "" ||
            !Number.isFinite(Number(min)) || !Number.isFinite(Number(max)) || !Number.isFinite(Number(point))) {
            return { error: `Enter valid numbers for grade ${grade}.` };
        }

        if (Number(min) > Number(max)) {
            return { error: `Minimum cannot be higher than maximum for grade ${grade}.` };
        }

        grading.push({ grade, min: Number(min), max: Number(max), point: Number(point), remark: read("remark") });
    }

    if (!grading.length) return { error: "Add at least one grade." };

    return { grading };
}

function saveGradingSystem() {

    const result = readGradingEditor();

    if (result.error) {
        setGradingMessage(result.error);
        return;
    }

    state.grading = result.grading;

    setStorage(STORAGE.cgpaGrading, state.grading);

    renderGradingTable();

    closeGradingModal();

    const preview = document.getElementById("previewScreen");

    if (state.template === "cgpa" && state.student && preview && !preview.hidden) {
        generateCGPAReport();
        fitReportToPage();
    }
}


/* =========================================================
   17. REPORT COLOUR CUSTOMISATION
========================================================= */

const THEME_PRESETS = {
    navy:     { label: "Navy Blue & White", primary: "#14325c", secondary: "#1e6fd0", heading: "#14325c", header: "#14325c", accent: "#e8f1fc" },
    green:    { label: "Green & White",     primary: "#14633f", secondary: "#2e9e62", heading: "#14633f", header: "#14633f", accent: "#e6f5ec" },
    purple:   { label: "Purple & White",    primary: "#4b2a7b", secondary: "#8a5cd0", heading: "#4b2a7b", header: "#4b2a7b", accent: "#f0e9fb" },
    teal:     { label: "Teal & White",      primary: "#0f5f66", secondary: "#1aa3a8", heading: "#0f5f66", header: "#0f5f66", accent: "#e2f5f5" },
    burgundy: { label: "Burgundy & White",  primary: "#7a1f32", secondary: "#c0485f", heading: "#7a1f32", header: "#7a1f32", accent: "#fbe9ec" },
    gold:     { label: "Black & Gold",      primary: "#16130c", secondary: "#c19a1f", heading: "#16130c", header: "#16130c", accent: "#fbf3d6" },
    custom:   { label: "Custom School Colours", primary: "#14325c", secondary: "#1e6fd0", heading: "#14325c", header: "#14325c", accent: "#e8f1fc" }
};

const THEME_FIELDS = [
    ["primary", "colorPrimary"],
    ["secondary", "colorSecondary"],
    ["heading", "colorHeading"],
    ["header", "colorHeader"],
    ["accent", "colorAccent"]
];

function isHex(value) {
    return /^#[0-9a-f]{6}$/i.test(String(value || ""));
}

/* Readable text colour for a given background */
function textOn(hex) {

    const value = parseInt(hex.slice(1), 16);

    const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map(channel => {
        const c = channel / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });

    const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];

    return luminance > 0.45 ? "#1b2430" : "#ffffff";
}

/* Mixes a colour with white. percent = how much of the colour to keep.
   Replaces CSS color-mix(), which the PDF library cannot read. */
function mixHex(hex, percent) {
    const v = parseInt(hex.slice(1), 16);
    const mix = c => Math.round(c * percent + 255 * (1 - percent));
    const r = mix((v >> 16) & 255), g = mix((v >> 8) & 255), b = mix(v & 255);
    return "#" + [r, g, b].map(n => n.toString(16).padStart(2, "0")).join("");
}

function normaliseTheme(theme) {

    const base = THEME_PRESETS.navy;
    const source = theme && typeof theme === "object" ? theme : {};

    const result = { preset: THEME_PRESETS[source.preset] ? source.preset : "custom" };

    THEME_FIELDS.forEach(([key]) => {
        result[key] = isHex(source[key]) ? source[key] : base[key];
    });

    return result;
}

function applyTheme(theme) {

    const target = document.getElementById("reportScale");

    if (!target) return;

    target.style.setProperty("--rc-primary", theme.primary);
    target.style.setProperty("--rc-secondary", theme.secondary);
    target.style.setProperty("--rc-heading", theme.heading);
    target.style.setProperty("--rc-th", theme.header);
    target.style.setProperty("--rc-accent", theme.accent);
    target.style.setProperty("--rc-on-primary", textOn(theme.primary));
    target.style.setProperty("--rc-on-th", textOn(theme.header));
    target.style.setProperty("--rc-tint", mixHex(theme.primary, 0.07));
    target.style.setProperty("--rc-line", mixHex(theme.primary, 0.30));
}

function themesEqual(a, b) {
    return THEME_FIELDS.every(([key]) => a[key].toLowerCase() === b[key].toLowerCase()) && a.preset === b.preset;
}

function updateThemeControls() {

    THEME_FIELDS.forEach(([key, id]) => {
        const input = document.getElementById(id);
        if (input) input.value = state.theme[key];
    });

    document.querySelectorAll(".preset-chip").forEach(chip => {
        chip.setAttribute("aria-checked", String(chip.dataset.preset === state.theme.preset));
    });

    const status = document.getElementById("themeStatus");

    if (status) {
        status.textContent = themesEqual(state.theme, state.savedTheme) ? "" : "Not saved yet";
        status.style.color = "#a86a00";
    }
}

function renderPresetChips() {

    const list = document.getElementById("presetList");

    if (!list) return;

    list.innerHTML = Object.entries(THEME_PRESETS).map(([id, preset]) => `
        <button type="button" class="preset-chip" role="radio" aria-checked="false" data-preset="${id}">
            <span class="preset-swatch" style="background:linear-gradient(135deg, ${preset.primary} 0 50%, ${preset.secondary} 50% 100%)"></span>
            <span>${safeText(preset.label)}</span>
        </button>
    `).join("");
}

function choosePreset(id) {

    const preset = THEME_PRESETS[id];

    if (!preset) return;

    /* "Custom" keeps whatever colours are currently shown */
    if (id === "custom") {
        state.theme = { ...state.theme, preset: "custom" };
    } else {
        state.theme = normaliseTheme({ ...preset, preset: id });
    }

    applyTheme(state.theme);
    updateThemeControls();
}

function onColourInput() {

    const next = { preset: "custom" };

    THEME_FIELDS.forEach(([key, id]) => {
        next[key] = document.getElementById(id)?.value || state.theme[key];
    });

    state.theme = normaliseTheme(next);

    applyTheme(state.theme);
    updateThemeControls();
}

function saveTheme() {

    if (!setStorage(STORAGE.theme, state.theme)) {
        const status = document.getElementById("themeStatus");
        if (status) { status.textContent = "Could not save colours on this device."; status.style.color = "#d64b4b"; }
        return;
    }

    state.savedTheme = { ...state.theme };

    updateThemeControls();

    const status = document.getElementById("themeStatus");
    if (status) { status.textContent = "Colours saved"; status.style.color = "#16845b"; }
}

function resetTheme() {

    state.theme = { ...state.savedTheme };

    applyTheme(state.theme);
    updateThemeControls();
}

function loadTheme() {

    state.savedTheme = normaliseTheme(getStorage(STORAGE.theme, null));
    state.theme = { ...state.savedTheme };

    renderPresetChips();
    applyTheme(state.theme);
    updateThemeControls();
}

function toggleThemePanel() {

    const panel = document.getElementById("themePanel");
    const button = document.getElementById("toggleThemePanel");

    if (!panel) return;

    panel.hidden = !panel.hidden;

    if (button) button.setAttribute("aria-expanded", String(!panel.hidden));
}


/* =========================================================
   18. A4 FIT AND PREVIEW SCALING
========================================================= */

function activeSheet() {

    const article = document.querySelector(".report-paper:not([hidden])");

    return article ? article.querySelector(".report-sheet") : null;
}

/* If a long subject list would overflow one page, tighten the
   spacing step by step until everything fits on the A4 sheet. */
function fitReportToPage() {

    const sheet = activeSheet();

    if (!sheet) return;

    const levels = ["", "dense-1", "dense-2", "dense-3"];

    for (const level of levels) {

        sheet.classList.remove("dense-1", "dense-2", "dense-3");

        if (level) sheet.classList.add(level);

        const frame = sheet.querySelector(".rc-frame");

        if (frame.scrollHeight <= frame.clientHeight + 1) break;
    }

    scalePreview();
}

/* Keeps true A4 proportions on small screens by scaling the sheet */
function scalePreview() {

    const stage = document.getElementById("reportStage");
    const scaler = document.getElementById("reportScale");

    if (!stage || !scaler) return;

    const parent = stage.parentElement;

    scaler.style.transform = "none";
    stage.style.width = "";
    stage.style.height = "";

    const naturalWidth = scaler.offsetWidth;
    const naturalHeight = scaler.offsetHeight;
    const available = parent.clientWidth;

    if (!naturalWidth || !available) return;

    const scale = Math.min(1, available / naturalWidth);

    scaler.style.transform = `scale(${scale})`;
    stage.style.width = `${naturalWidth * scale}px`;
    stage.style.height = `${naturalHeight * scale}px`;
}


/* =========================================================
   19. PREVIEW
========================================================= */

function generatePreview() {

    if (!state.student) return;

    clearValidation();
    hidePrintHint();

    const heading = document.getElementById("previewHeading");
    const description = document.getElementById("previewDescription");

    if (state.template === "cgpa") {
        if (heading) heading.textContent = "Academic Transcript Preview";
        if (description) description.textContent = "Review the academic transcript before printing.";
    } else {
        if (heading) heading.textContent = "Report Card Preview";
        if (description) description.textContent = "Review the academic report before printing.";
    }

    loadSchoolInformation();

    let success = false;

    try {
        success = state.template === "cgpa" ? generateCGPAReport() : generateStandardReport();
    } catch (error) {
        console.error("Report generation failed:", error);
        showValidation("Something went wrong while generating the report. Check the console for details.");
        success = false;
    }

    toggleGradingButton();

    if (!success) {

        document.getElementById("standardReport").hidden = true;
        document.getElementById("cgpaReport").hidden = true;

        const message = document.getElementById("reportValidation")?.textContent;

        const emptyMessage = document.getElementById("emptyStateMessage");
        if (emptyMessage && message) emptyMessage.textContent = message;

        clearValidation();

        showScreen("emptyState");

        return;
    }

    showScreen("previewScreen");

    requestAnimationFrame(() => {
        fitReportToPage();
        /* Images (logo, photo) can change height after they load */
        setTimeout(fitReportToPage, 350);
    });
}

function ensureGradingButton() {

    if (document.getElementById("openGradingModal")) return;

    const actions = document.querySelector(".preview-actions");

    if (!actions) return;

    const button = document.createElement("button");

    button.type = "button";
    button.id = "openGradingModal";
    button.className = "secondary-button";
    button.textContent = "Grading System";
    button.hidden = true;

    actions.insertBefore(button, actions.firstChild);

    button.addEventListener("click", openGradingModal);
}

function toggleGradingButton() {
    const button = document.getElementById("openGradingModal");
    if (button) button.hidden = state.template !== "cgpa";
}


/* =========================================================
   20. PRINT AND PDF (A4)

   Download PDF builds a real PDF file (html2canvas + jsPDF),
   so it works on phones and tablets too.
   Print Report uses the normal print dialog on computers and
   opens the PDF on phones, where window.print() is unreliable.
========================================================= */

function showPrintHint(text) {
    const box = document.getElementById("printHint");
    if (!box) return;
    box.textContent = text;
    box.hidden = false;
}

function hidePrintHint() {
    const box = document.getElementById("printHint");
    if (box) box.hidden = true;
}

function isMobileDevice() {
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
        window.matchMedia("(pointer: coarse)").matches;
}

function reportFileName() {
    const name = String(getStudentName(state.student))
        .replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "_") || "Student";
    return `${name}_${state.template === "cgpa" ? "Transcript" : "Report_Card"}.pdf`;
}

async function buildPDF() {

    if (!window.html2canvas || !(window.jspdf && window.jspdf.jsPDF)) {
        throw new Error("PDF libraries did not load. Check your internet connection.");
    }

    fitReportToPage();

    const sheet = activeSheet();
    if (!sheet) throw new Error("No report is open.");

    window.scrollTo(0, 0);
    await new Promise(resolve => setTimeout(resolve, 150));

    const canvas = await html2canvas(sheet, {
        scale: isMobileDevice() ? 2 : 3,
        useCORS: true,
        backgroundColor: "#ffffff",
        logging: false,
        windowWidth: 1280,
        onclone: doc => {
            const scaler = doc.getElementById("reportScale");
            if (scaler) scaler.style.transform = "none";
            const stage = doc.getElementById("reportStage");
            if (stage) { stage.style.width = "210mm"; stage.style.height = "auto"; }
        }
    });

    const pdf = new window.jspdf.jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

    const height = Math.min(297, 210 * canvas.height / canvas.width);

    pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, 210, height);

    return pdf;
}

function setBusy(button, busy, label) {
    if (!button) return;
    if (busy) {
        button.dataset.label = button.textContent;
        button.textContent = label;
        button.disabled = true;
    } else {
        button.textContent = button.dataset.label || button.textContent;
        button.disabled = false;
    }
}

async function downloadPDF() {

    const button = document.getElementById("downloadPDF");

    setBusy(button, true, "Preparing PDF…");

    try {
        const pdf = await buildPDF();
        pdf.save(reportFileName());
        hidePrintHint();
    } catch (error) {
        console.error("PDF error:", error);
        showPrintHint("Could not create the PDF (" + error.message + "). Opening the print window instead: choose “Save as PDF”.");
        window.print();
    } finally {
        setBusy(button, false);
    }
}

async function printReport() {

    /* Computers: normal browser print dialog */
    if (!isMobileDevice()) {
        fitReportToPage();
        window.print();
        return;
    }

    /* Phones and tablets: open the PDF so it can be printed or shared */
    const button = document.getElementById("printReport");
    const popup = window.open("", "_blank");

    setBusy(button, true, "Preparing…");

    try {
        const pdf = await buildPDF();

        if (popup) {
            popup.location.href = URL.createObjectURL(pdf.output("blob"));
        } else {
            pdf.save(reportFileName());
        }

        showPrintHint("The PDF is ready. Use your phone's Share or Print option to print it.");
    } catch (error) {
        console.error("Print error:", error);
        if (popup) popup.close();
        showPrintHint("Could not prepare the report: " + error.message);
    } finally {
        setBusy(button, false);
    }
}


/* =========================================================
   21. EVENT LISTENERS
========================================================= */

function bindEvents() {

    document.querySelectorAll(".select-template").forEach(card => {
        card.addEventListener("click", () => selectTemplate(card.dataset.template));
    });

    const search = document.getElementById("studentSearch");
    const suggestions = document.getElementById("studentSuggestions");

    if (search) {
        search.addEventListener("input", () => {
            if (state.student) clearStudentSelection();
            renderStudentSuggestions(search.value);
        });
    }

    if (suggestions) {
        suggestions.addEventListener("click", event => {

            const button = event.target.closest("[data-student-index]");

            if (!button) return;

            const student = suggestions._searchResults?.[Number(button.dataset.studentIndex)];

            if (!student) return;

            selectStudent(student);

            if (search) search.value = getStudentName(student);
        });
    }

    document.addEventListener("click", event => {
        if (suggestions && !suggestions.hidden && !event.target.closest(".student-selection-card")) {
            suggestions.hidden = true;
        }
    });

    /* Navigation */

    document.getElementById("backToTemplates")?.addEventListener("click", () => showScreen("templateScreen"));
    document.getElementById("selectAnotherStudent")?.addEventListener("click", () => showScreen("studentScreen"));
    document.getElementById("changeTemplate")?.addEventListener("click", () => showScreen("templateScreen"));
    document.getElementById("returnToSelection")?.addEventListener("click", () => showScreen("studentScreen"));
    document.getElementById("returnToSelectionEmpty")?.addEventListener("click", () => showScreen("studentScreen"));

    /* Actions */

    document.getElementById("generatePreview")?.addEventListener("click", generatePreview);
    document.getElementById("printReport")?.addEventListener("click", printReport);
    document.getElementById("downloadPDF")?.addEventListener("click", downloadPDF);

    /* Colours */

    document.getElementById("toggleThemePanel")?.addEventListener("click", toggleThemePanel);

    document.getElementById("presetList")?.addEventListener("click", event => {
        const chip = event.target.closest(".preset-chip");
        if (chip) choosePreset(chip.dataset.preset);
    });

    THEME_FIELDS.forEach(([, id]) => {
        document.getElementById(id)?.addEventListener("input", onColourInput);
    });

    document.getElementById("saveTheme")?.addEventListener("click", saveTheme);
    document.getElementById("resetTheme")?.addEventListener("click", resetTheme);

    /* Keep the A4 preview fitted to the screen */

    window.addEventListener("resize", scalePreview);
    window.addEventListener("orientationchange", () => setTimeout(scalePreview, 200));

    window.addEventListener("beforeprint", () => {
        const scaler = document.getElementById("reportScale");
        if (scaler) scaler.style.transform = "none";
    });

    window.addEventListener("afterprint", scalePreview);

    /* Grading modal */

    document.getElementById("closeGradingModal")?.addEventListener("click", closeGradingModal);

    document.getElementById("gradingModal")?.addEventListener("click", event => {
        if (event.target.id === "gradingModal") closeGradingModal();
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") closeGradingModal();
    });

    document.getElementById("gradingScale")?.addEventListener("change", event => {

        const value = event.target.value;

        if (DEFAULT_GRADING[value]) {
            renderGradingEditor(DEFAULT_GRADING[value]);
            setGradingMessage("Preset loaded. Select Save Grading System to apply it.");
        }
    });

    document.getElementById("configureGrading")?.addEventListener("click", () => {

        const value = document.getElementById("gradingScale")?.value;

        renderGradingEditor(DEFAULT_GRADING[value] || state.grading);

        setGradingMessage("Grading settings loaded. Edit the values, then save.");
    });

    document.getElementById("addGradeRow")?.addEventListener("click", () => addGradingEditorRow());

    document.getElementById("gradingEditorRows")?.addEventListener("click", event => {
        const remove = event.target.closest(".remove-grade-row");
        if (remove) remove.closest("tr")?.remove();
    });

    document.getElementById("saveGrading")?.addEventListener("click", saveGradingSystem);

    const headRow = document.querySelector(".grading-editor-table thead tr");

    if (headRow && headRow.children.length === 5) {
        headRow.appendChild(document.createElement("th"));
    }
}


/* =========================================================
   22. INITIALISE
========================================================= */

function init() {

    injectHiddenFix();

    restorePreferredTemplate();

    loadWorkspace();

    loadSchoolInformation();

    loadStudents();

    loadGradingSystem();

    loadTheme();

    ensureGradingButton();

    bindEvents();

    showScreen("templateScreen");
}

document.addEventListener("DOMContentLoaded", init);
