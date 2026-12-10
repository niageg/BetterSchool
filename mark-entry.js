document.addEventListener("DOMContentLoaded", function () {

"use strict";

// ==========================================
// 1. LOAD EXISTING DATA
// ==========================================

function readJSON(key, fallback) {
    try {
        const value = localStorage.getItem(key);
        return value ? JSON.parse(value) : fallback;
    } catch (error) {
        console.error("Storage error:", error);
        return fallback;
    }
}

const academic = readJSON("betterResultsAcademicSetup", {});
const school = readJSON("betterResultsSchoolSetup", {});

const workspace = [
    academic.session || "default-session",
    academic.term || "default-term",
    academic.className || "default-class"
].join("_").toLowerCase().replace(/[^a-z0-9_-]/g, "-");

const studentKey = `betterResultsStudents_${workspace}`;
const marksKey = `betterResultsMarks_${workspace}`;

const students = readJSON(studentKey, []);
const subjects = readJSON("betterResultsSubjects", []);

let records = readJSON(marksKey, []);


// ==========================================
// 2. NORMALISE STUDENTS AND SUBJECTS
// ==========================================

const studentList = students.map((student, index) => ({
    ...student,
    id: String(student.id ?? student.admissionNumber ?? index),
    name: student.name || student.fullName || "",
    admissionNumber: student.admissionNumber || student.admissionNo || ""
}));

const subjectList = subjects.map((subject, index) => {

    if (typeof subject === "string") {
        return {
            id: subject.toLowerCase().replace(/\s+/g, "-"),
            name: subject
        };
    }

    return {
        ...subject,
        id: String(subject.id ?? subject.name ?? index),
        name: subject.name || subject.subjectName || ""
    };
});


// ==========================================
// 3. ASSESSMENT CONFIGURATION
// ==========================================

const config =
    school.assessment ||
    school.assessmentStructure ||
    school.assessmentConfiguration ||
    school.assessmentSettings ||
    {};

function getComponents() {

    const saved =
        config.components ||
        config.assessments ||
        config.items ||
        [];

    if (Array.isArray(saved) && saved.length) {

        return saved.map((item, index) => ({
            id: String(item.id || `component-${index}`),
            name: item.name || item.label || `Assessment ${index + 1}`,
            maximum: Number(
                item.maximum ??
                item.maxMarks ??
                item.maxScore ??
                item.max
            )
        }));
    }

    const option = String(
        config.option ||
        config.type ||
        config.structure ||
        "one-ca"
    ).toLowerCase();

    const ca1 = Number(config.ca1 ?? config.firstCA ?? 30);
    const ca2 = Number(config.ca2 ?? config.secondCA ?? 20);
    const exam = Number(config.exam ?? config.examination ?? 70);

    if (
        option.includes("two") ||
        option.includes("2") ||
        config.twoCA
    ) {
        return [
            { id: "ca1", name: "First CA", maximum: ca1 },
            { id: "ca2", name: "Second CA", maximum: ca2 },
            { id: "exam", name: "Examination", maximum: exam }
        ];
    }

    return [
        { id: "ca", name: "CA", maximum: ca1 },
        { id: "exam", name: "Examination", maximum: exam }
    ];
}

let components = getComponents();

if (
    !components.length ||
    components.some(component =>
        !Number.isFinite(component.maximum) ||
        component.maximum <= 0
    )
) {
    components = [
        { id: "ca", name: "CA", maximum: 30 },
        { id: "exam", name: "Examination", maximum: 70 }
    ];
}

const maximumTotal = components.reduce(
    (sum, component) => sum + component.maximum,
    0
);

const allowDecimal =
    config.allowDecimal === true ||
    config.decimalMarks === true;


// ==========================================
// 4. GRADING SYSTEM
// ==========================================

const defaultGrades = [
    { grade: "A", min: 70, max: 100, remark: "Excellent" },
    { grade: "B", min: 60, max: 69, remark: "Very Good" },
    { grade: "C", min: 50, max: 59, remark: "Good" },
    { grade: "D", min: 45, max: 49, remark: "Fair" },
    { grade: "E", min: 40, max: 44, remark: "Pass" },
    { grade: "F", min: 0, max: 39, remark: "Fail" }
];

const savedGrades =
    school.grading?.grades ||
    school.gradingSystem?.grades ||
    school.grades ||
    [];

const grades =
    Array.isArray(savedGrades) && savedGrades.length
        ? savedGrades.map(item => ({
            grade: item.grade || item.letter,
            min: Number(item.min ?? item.minimum),
            max: Number(item.max ?? item.maximum),
            remark: item.remark || item.description || ""
        }))
        : defaultGrades;

function getGrade(percentage) {
    return grades.find(grade =>
        percentage >= grade.min &&
        percentage <= grade.max
    ) || null;
}


// ==========================================
// 5. ACADEMIC SUMMARY (elements removed from page)
// ==========================================

const sessionEl = document.getElementById("session");
const termEl = document.getElementById("term");
const classEl = document.getElementById("className");

if (sessionEl) sessionEl.textContent = academic.session || "Not set";
if (termEl) termEl.textContent = academic.term || "Not set";
if (classEl) classEl.textContent = academic.className || "Not set";


// ==========================================
// 6. SCREEN NAVIGATION
// ==========================================

const methodScreen = document.getElementById("methodScreen");
const individualScreen = document.getElementById("individualScreen");
const bookScreen = document.getElementById("bookScreen");

function showScreen(screen) {
    methodScreen.hidden = screen !== "method";
    individualScreen.hidden = screen !== "individual";
    bookScreen.hidden = screen !== "book";
}

document.getElementById("individualMethod").onclick = () => showScreen("individual");
document.getElementById("bookMethod").onclick = () => showScreen("book");
document.getElementById("backFromIndividual").onclick = () => showScreen("method");
document.getElementById("backFromBook").onclick = () => showScreen("method");


// ==========================================
// 7. POPULATE SUBJECTS
// ==========================================

function populateSubjects(select) {
    subjectList.forEach(subject => {
        const option = document.createElement("option");
        option.value = subject.id;
        option.textContent = subject.name;
        select.appendChild(option);
    });
}

const individualSubject = document.getElementById("individualSubject");
const bookSubject = document.getElementById("bookSubject");

populateSubjects(individualSubject);
populateSubjects(bookSubject);


// ==========================================
// 8. SHARED FUNCTIONS
// ==========================================

function normalise(value) {
    return String(value || "").trim().toLowerCase();
}

function getRecord(studentId, subjectId) {
    return records.find(record =>
        String(record.studentId) === String(studentId) &&
        String(record.subjectId) === String(subjectId)
    );
}

function saveStorage() {
    localStorage.setItem(marksKey, JSON.stringify(records));
}

function makeResult(scores) {

    let total = 0;
    const missing = [];
    let invalid = false;

    components.forEach(component => {

        const value = scores[component.id];

        if (value === "" || value === undefined || value === null) {
            missing.push(component.name);
            return;
        }

        const number = Number(value);

        if (
            !Number.isFinite(number) ||
            number < 0 ||
            number > component.maximum ||
            (!allowDecimal && !Number.isInteger(number))
        ) {
            invalid = true;
            return;
        }

        total += number;
    });

    const complete = missing.length === 0 && !invalid;
    const percentage = complete ? total / maximumTotal * 100 : null;
    const grade = complete ? getGrade(percentage) : null;

    return { total, missing, invalid, complete, percentage, grade };
}

function createId() {
    return window.crypto?.randomUUID
        ? window.crypto.randomUUID()
        : String(Date.now()) + Math.random().toString(16).slice(2);
}

function showMessage(elementId, message, success) {
    const element = document.getElementById(elementId);
    element.textContent = message;
    element.className = success ? "message success" : "message error";
}


// ==========================================
// 9. INDIVIDUAL ENTRY
// ==========================================

let selectedStudent = null;

const studentSearch = document.getElementById("studentSearch");
const suggestions = document.getElementById("studentSuggestions");
const individualFields = document.getElementById("individualFields");
const individualAssessment = document.getElementById("individualAssessment");

function searchStudents(query) {

    suggestions.innerHTML = "";

    if (!query.trim()) {
        suggestions.hidden = true;
        return;
    }

    const matches = studentList.filter(student =>
        normalise(student.name).includes(normalise(query)) ||
        normalise(student.admissionNumber).includes(normalise(query))
    );

    suggestions.hidden = false;

    if (!matches.length) {
        suggestions.textContent = "No matching student found.";
        return;
    }

    matches.slice(0, 10).forEach(student => {

        const button = document.createElement("button");
        button.type = "button";
        button.className = "suggestion-item";

        const name = document.createElement("strong");
        name.textContent = student.name;

        const admission = document.createElement("small");
        admission.textContent = student.admissionNumber || "No admission number";

        button.append(name, admission);
        button.onclick = () => selectIndividualStudent(student);

        suggestions.appendChild(button);
    });
}

studentSearch.addEventListener("input", () => {
    selectedStudent = null;
    individualAssessment.hidden = true;
    document.getElementById("studentSelected").hidden = true;
    searchStudents(studentSearch.value);
});


// ==========================================
// 10. INDIVIDUAL ASSESSMENT FIELDS
// ==========================================

function renderIndividualFields() {

    individualFields.innerHTML = "";

    components.forEach(component => {

        const wrapper = document.createElement("div");
        wrapper.className = "assessment-field";

        const label = document.createElement("label");
        label.textContent = `${component.name} / ${component.maximum}`;

        const input = document.createElement("input");
        input.type = "number";
        input.min = "0";
        input.max = component.maximum;
        input.step = allowDecimal ? "any" : "1";
        input.placeholder = "Enter score";
        input.dataset.component = component.id;

        const error = document.createElement("small");

        input.addEventListener("input", () => {

            const value = input.value;
            const number = Number(value);

            if (
                value !== "" &&
                (
                    number < 0 ||
                    number > component.maximum ||
                    (!allowDecimal && !Number.isInteger(number))
                )
            ) {
                error.textContent = `Enter a score between 0 and ${component.maximum}.`;
                error.className = "field-error";
            } else {
                error.textContent = "";
            }
        });

        wrapper.append(label, input, error);
        individualFields.appendChild(wrapper);
    });
}

renderIndividualFields();


// ==========================================
// 11. SELECT INDIVIDUAL STUDENT
// ==========================================

function selectIndividualStudent(student) {

    selectedStudent = student;

    studentSearch.value = student.name;
    suggestions.hidden = true;

    document.getElementById("studentSelected").hidden = false;
    document.getElementById("studentName").textContent = student.name;
    document.getElementById("studentAdmission").textContent =
        student.admissionNumber || "No admission number";
    document.getElementById("studentAvatar").textContent =
        student.name.charAt(0).toUpperCase();

    individualAssessment.hidden = !individualSubject.value;

    loadIndividualRecord();
}

function collectIndividualScores() {

    const scores = {};

    individualFields.querySelectorAll("input").forEach(input => {
        scores[input.dataset.component] = input.value;
    });

    return scores;
}

function loadIndividualRecord() {

    if (!selectedStudent || !individualSubject.value) {
        return;
    }

    const existing = getRecord(selectedStudent.id, individualSubject.value);

    individualFields.querySelectorAll("input").forEach(input => {
        input.value = existing?.scores?.[input.dataset.component] ?? "";
    });

    document.getElementById("individualMessage").textContent =
        existing ? "Existing marks loaded. You can update them." : "";
}

individualSubject.addEventListener("change", () => {

    if (!selectedStudent) return;

    individualAssessment.hidden = !individualSubject.value;

    if (individualSubject.value) {
        loadIndividualRecord();
    }
});


// ==========================================
// 12. SAVE INDIVIDUAL MARKS
// ==========================================

function saveIndividualMarks() {

    if (!selectedStudent || !individualSubject.value) {
        showMessage("individualMessage", "Please select a student and subject.", false);
        return false;
    }

    const scores = collectIndividualScores();
    const result = makeResult(scores);

    if (result.invalid) {
        showMessage("individualMessage", "Please correct the invalid scores.", false);
        return false;
    }

    const subject = subjectList.find(item => item.id === individualSubject.value);

    const existingIndex = records.findIndex(record =>
        String(record.studentId) === String(selectedStudent.id) &&
        String(record.subjectId) === String(subject.id)
    );

    const record = {
        id: existingIndex >= 0 ? records[existingIndex].id : createId(),

        studentId: selectedStudent.id,
        studentName: selectedStudent.name,
        admissionNumber: selectedStudent.admissionNumber || "",

        subjectId: subject.id,
        subjectName: subject.name,

        academicSession: academic.session || "",
        term: academic.term || "",
        className: academic.className || "",

        scores,

        total: result.complete ? result.total : null,
        maximum: maximumTotal,
        percentage: result.percentage,
        grade: result.grade?.grade || null,
        remark: result.grade?.remark || null,
        status: result.complete ? "complete" : "incomplete",

        updatedAt: new Date().toISOString()
    };

    if (existingIndex >= 0) {
        records[existingIndex] = record;
    } else {
        records.push(record);
    }

    saveStorage();

    showMessage(
        "individualMessage",
        result.complete
            ? "Marks saved successfully!"
            : "Incomplete marks saved. You can complete them later.",
        true
    );

    return true;
}

document.getElementById("saveIndividual").onclick = saveIndividualMarks;

document.getElementById("saveNext").onclick = () => {

    if (!saveIndividualMarks()) return;

    const index = studentList.findIndex(student => student.id === selectedStudent.id);
    const nextStudent = studentList[index + 1];

    if (!nextStudent) {
        showMessage("individualMessage", "Marks saved. You have reached the last student.", true);
        return;
    }

    selectIndividualStudent(nextStudent);
};


// ==========================================
// 13. BULK ENTRY / MARKS BOOK
// ==========================================

const bookWorkspace = document.getElementById("bookWorkspace");
const bookContainer = document.getElementById("marksBookContainer");

let bookRows = [];


// ==========================================
// 14. SUBJECT-SPECIFIC DRAFT STORAGE
// ==========================================

function draftKey(subjectId) {
    return `betterResultsDraft_${workspace}_${subjectId}`;
}

function loadSubjectMarks(subjectId) {

    const draft = readJSON(draftKey(subjectId), null);

    if (Array.isArray(draft)) {
        return draft;
    }

    return studentList.map(student => {

        const existing = getRecord(student.id, subjectId);

        return {
            studentId: student.id,
            scores: existing?.scores || {}
        };
    });
}

function saveBookDraft() {

    if (!bookSubject.value) return;

    const draft = bookRows.map(row => ({
        studentId: row.student.id,
        scores: row.scores
    }));

    localStorage.setItem(draftKey(bookSubject.value), JSON.stringify(draft));
}


// ==========================================
// 15. SUBJECT CHANGE
// ==========================================

bookSubject.addEventListener("change", renderMarksBook);


// ==========================================
// 16. RENDER EXCEL-LIKE MARKS TABLE
// ==========================================

function renderMarksBook() {

    const subjectId = bookSubject.value;

    bookContainer.innerHTML = "";
    document.getElementById("bookMessage").textContent = "";

    if (!subjectId) {
        bookWorkspace.hidden = true;
        return;
    }

    bookWorkspace.hidden = false;

    const savedRows = loadSubjectMarks(subjectId);

    bookRows = studentList.map(student => {

        const saved = savedRows.find(item =>
            String(item.studentId) === String(student.id)
        );

        return {
            student,
            scores: { ...(saved?.scores || {}) },
            inputs: []
        };
    });

    // TABLE WRAPPER
    const wrapper = document.createElement("div");
    wrapper.className = "marks-table-wrapper";

    const table = document.createElement("table");
    table.className = "marks-table";

    // TABLE HEADER
    const thead = document.createElement("thead");
    const header = document.createElement("tr");

    ["S/N", "Admission Number", "Student Name"].forEach(title => {
        const th = document.createElement("th");
        th.textContent = title;
        header.appendChild(th);
    });

    components.forEach(component => {
        const th = document.createElement("th");
        th.textContent = `${component.name} (${component.maximum})`;
        header.appendChild(th);
    });

    ["Total", "Percentage", "Grade", "Remark"].forEach(title => {
        const th = document.createElement("th");
        th.textContent = title;
        header.appendChild(th);
    });

    thead.appendChild(header);
    table.appendChild(thead);

    // TABLE BODY
    const tbody = document.createElement("tbody");

    bookRows.forEach((row, index) => {

        const tr = document.createElement("tr");

        const serial = document.createElement("td");
        serial.textContent = index + 1;
        serial.className = "serial-cell";
        tr.appendChild(serial);

        const admission = document.createElement("td");
        admission.textContent = row.student.admissionNumber || "—";
        admission.className = "admission-cell";
        tr.appendChild(admission);

        const name = document.createElement("td");
        name.textContent = row.student.name;
        name.className = "student-name-cell";
        tr.appendChild(name);

        components.forEach(component => {
            const td = document.createElement("td");
            td.appendChild(createBookInput(row, component));
            tr.appendChild(td);
        });

        const total = document.createElement("td");
        const percentage = document.createElement("td");
        const grade = document.createElement("td");
        const remark = document.createElement("td");

        total.className = "book-total";
        percentage.className = "book-percentage";
        grade.className = "book-grade";
        remark.className = "book-remark";

        tr.append(total, percentage, grade, remark);
        tbody.appendChild(tr);

        row.desktopTotal = total;
        row.desktopPercentage = percentage;
        row.desktopGrade = grade;
        row.desktopRemark = remark;
    });

    table.appendChild(tbody);
    wrapper.appendChild(table);
    bookContainer.appendChild(wrapper);

    bookRows.forEach(updateBookRow);
    updateBookSummary();
}


// ==========================================
// 17. CREATE SCORE INPUT
// ==========================================

function createBookInput(row, component) {

    const input = document.createElement("input");

    input.type = "number";
    input.min = "0";
    input.max = component.maximum;
    input.step = allowDecimal ? "any" : "1";
    input.placeholder = "—";
    input.inputMode = "decimal";
    input.dataset.component = component.id;
    input.value = row.scores[component.id] ?? "";

    input.addEventListener("input", () => {
        row.scores[component.id] = input.value;
        updateBookRow(row);
        updateBookSummary();
        saveBookDraft();
    });

    return input;
}


// ==========================================
// 18. AUTOMATIC CALCULATION
// ==========================================

function updateBookRow(row) {

    const result = makeResult(row.scores);

    row.desktopTotal.textContent =
        result.complete ? `${result.total}/${maximumTotal}` : "—";

    row.desktopPercentage.textContent =
        result.complete ? `${result.percentage.toFixed(1)}%` : "—";

    row.desktopGrade.textContent = result.grade?.grade || "—";
    row.desktopRemark.textContent = result.grade?.remark || "—";
}


// ==========================================
// 19. UPDATE COMPLETION SUMMARY
// ==========================================

function updateBookSummary() {

    let completed = 0;

    bookRows.forEach(row => {
        if (makeResult(row.scores).complete) {
            completed++;
        }
    });

    const total = bookRows.length;

    document.getElementById("bookStudentCount").textContent = total;
    document.getElementById("bookCompleted").textContent = completed;
    document.getElementById("bookRemaining").textContent = total - completed;

    document.getElementById("bookProgress").style.width =
        total ? `${completed / total * 100}%` : "0%";
}


// ==========================================
// 20. SAVE ALL MARKS
// ==========================================

document.getElementById("saveAll").onclick = () => {

    const subject = subjectList.find(item => item.id === bookSubject.value);

    if (!subject) return;

    if (!bookRows.length) {
        showMessage("bookMessage", "There are no registered students in this class.", false);
        return;
    }

    let saved = 0;
    let invalid = 0;

    bookRows.forEach(row => {

        const result = makeResult(row.scores);

        if (result.invalid) {
            invalid++;
            return;
        }

        const existingIndex = records.findIndex(record =>
            String(record.studentId) === String(row.student.id) &&
            String(record.subjectId) === String(subject.id)
        );

        const record = {
            id: existingIndex >= 0 ? records[existingIndex].id : createId(),

            studentId: row.student.id,
            studentName: row.student.name,
            admissionNumber: row.student.admissionNumber || "",

            subjectId: subject.id,
            subjectName: subject.name,

            academicSession: academic.session || "",
            term: academic.term || "",
            className: academic.className || "",

            scores: { ...row.scores },

            total: result.complete ? result.total : null,
            maximum: maximumTotal,
            percentage: result.percentage,
            grade: result.grade?.grade || null,
            remark: result.grade?.remark || null,
            status: result.complete ? "complete" : "incomplete",

            updatedAt: new Date().toISOString()
        };

        if (existingIndex >= 0) {
            records[existingIndex] = record;
        } else {
            records.push(record);
        }

        saved++;
    });

    saveStorage();

    if (invalid === 0) {
        localStorage.removeItem(draftKey(subject.id));
    } else {
        saveBookDraft();
    }

    showMessage(
        "bookMessage",
        `${saved} student record(s) saved for ${subject.name}. ${invalid} invalid row(s) were not saved.`,
        invalid === 0
    );
};


// ==========================================
// 21. INITIAL PAGE STATE
// ==========================================

if (!studentList.length) {
    studentSearch.disabled = true;
    studentSearch.placeholder = "Register students before entering marks.";
    bookSubject.disabled = true;
}

if (!subjectList.length) {
    individualSubject.disabled = true;
    bookSubject.disabled = true;
}

showScreen("method");

});