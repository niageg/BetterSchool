"use strict";

/* =====================================================
   BETTERRESULTS
   ACCOUNT + SCHOOL SETTINGS
===================================================== */

/* 1. STORAGE KEYS */

const KEY = {
    school: "betterResultsSchoolSetup",
    teacher: "betterResultsTeacherProfile",
    sessions: "betterResultsAcademicSessions",
    assessment: "betterResultsAssessmentSettings",
    grading: "betterResultsGradingSystem",
    report: "betterResultsReportConfiguration",
    backupTime: "betterResultsLastBackup"
};

let saveTimer;


/* 2. GENERAL HELPERS */

function el(id) {
    return document.getElementById(id);
}

function on(id, event, callback) {
    const element = el(id);

    if (element) {
        element.addEventListener(event, callback);
    }
}

function readData(key, fallback = null) {
    try {
        const stored = localStorage.getItem(key);

        return stored === null
            ? fallback
            : JSON.parse(stored);

    } catch (error) {
        console.error(error);
        return fallback;
    }
}

function saveData(key, data) {
    try {
        localStorage.setItem(key, JSON.stringify(data));
        return true;

    } catch (error) {
        console.error(error);

        notify(
            "Storage is full or unavailable. Data could not be saved.",
            "error"
        );

        return false;
    }
}

function value(id, fallback = "") {
    return el(id)?.value ?? fallback;
}

function setText(id, content) {
    if (el(id)) {
        el(id).textContent = content;
    }
}

function escapeHTML(input) {
    return String(input ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function formatDate(date) {
    return new Date(date).toLocaleString("en-NG", {
        dateStyle: "medium",
        timeStyle: "short"
    });
}

function notify(message, type = "success") {
    const box = el("settingsNotification");

    if (!box) {
        console.log(message);
        return;
    }

    box.textContent = message;
    box.className = `settings-notification show ${type}`;

    clearTimeout(box.timer);

    box.timer = setTimeout(() => {
        box.classList.remove("show");
    }, 3500);
}


/* 3. ACCOUNT SETUP WIZARD */

function showSetupStep(step) {
    const accountStep = el("accountStep");
    const schoolStep = el("schoolSetupStep");

    if (accountStep) {
        accountStep.hidden = step !== "account";
    }

    if (schoolStep) {
        schoolStep.hidden = step !== "school";
    }

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

function showLoginForm() {
    if (el("loginForm")) {
        el("loginForm").hidden = false;
    }

    if (el("registrationForm")) {
        el("registrationForm").hidden = true;
    }

    el("showLogin")?.classList.add("active");
    el("showRegister")?.classList.remove("active");
}

function showRegistrationForm() {
    if (el("loginForm")) {
        el("loginForm").hidden = true;
    }

    if (el("registrationForm")) {
        el("registrationForm").hidden = false;
    }

    el("showRegister")?.classList.add("active");
    el("showLogin")?.classList.remove("active");
}

function initialiseSetupWizard() {

    on("showLogin", "click", showLoginForm);
    on("showRegister", "click", showRegistrationForm);

    on("goToRegister", "click", event => {
        event.preventDefault();
        showRegistrationForm();
    });

    on("goToLogin", "click", event => {
        event.preventDefault();
        showLoginForm();
    });

    // LOGIN

    on("loginForm", "submit", event => {
        event.preventDefault();

        notify(
            "Login is not connected yet. Firebase Authentication is required.",
            "error"
        );
    });

    // REGISTRATION

    on("registrationForm", "submit", event => {
        event.preventDefault();

        const name = value("registerName").trim();
        const email = value("registerEmail").trim();
        const phone = value("registerPhone").trim();

        const password = value("registerPassword");
        const confirmPassword = value("confirmPassword");

        if (
            !name ||
            !email ||
            !phone ||
            !password ||
            !confirmPassword
        ) {
            notify(
                "Please complete all registration fields.",
                "error"
            );

            return;
        }

        if (password.length < 6) {
            notify(
                "Password must contain at least 6 characters.",
                "error"
            );

            return;
        }

        if (password !== confirmPassword) {
            notify(
                "Your passwords do not match.",
                "error"
            );

            return;
        }

        // Save profile information only.
        // Passwords must never be saved in localStorage.

        const teacher = {
            name,
            email,
            phone,
            role: "Teacher"
        };

        if (!saveData(KEY.teacher, teacher)) {
            return;
        }

        if (el("teacherName")) {
            el("teacherName").value = name;
        }

        if (el("teacherEmail")) {
            el("teacherEmail").value = email;
        }

        if (el("teacherPhone")) {
            el("teacherPhone").value = phone;
        }

        if (el("teacherRole")) {
            el("teacherRole").value = "Teacher";
        }

        showSetupStep("school");

        notify(
            "Profile details saved. Complete your school settings."
        );
    });

    // SHOW ACCOUNT PAGE FIRST

    showSetupStep("account");
    showLoginForm();
}


/* 4. SETTINGS NAVIGATION */

function initialiseNavigation() {

    const buttons = document.querySelectorAll(
        ".settings-nav[data-target]"
    );

    buttons.forEach(button => {

        button.addEventListener("click", () => {

            const target = el(button.dataset.target);

            if (!target) return;

            target.scrollIntoView({
                behavior: "smooth",
                block: "start"
            });

            buttons.forEach(item => {
                item.classList.remove("active");
            });

            button.classList.add("active");

        });

    });

    if ("IntersectionObserver" in window) {

        const observer = new IntersectionObserver(entries => {

            entries.forEach(entry => {

                if (!entry.isIntersecting) return;

                buttons.forEach(button => {

                    button.classList.toggle(
                        "active",
                        button.dataset.target === entry.target.id
                    );

                });

            });

        }, {
            rootMargin: "-15% 0px -70% 0px"
        });

        document.querySelectorAll(".settings-panel").forEach(panel => {
            observer.observe(panel);
        });

    }
}


/* 5. AUTOMATIC SAVING */

function updateLastSaved() {

    const saved = localStorage.getItem(
        "betterResultsLastSaved"
    );

    setText(
        "lastSavedTime",
        saved ? formatDate(saved) : "Not saved yet"
    );
}

function autoSaveSettings() {

    clearTimeout(saveTimer);

    saveTimer = setTimeout(() => {

        const success = saveAllSettings();

        if (success) {

            localStorage.setItem(
                "betterResultsLastSaved",
                new Date().toISOString()
            );

            updateLastSaved();

        } else {

            notify("Saving failed", "error");

        }

    }, 700);
}


/* 6. SCHOOL INFORMATION */

function loadSchool() {

    const school = readData(KEY.school, {});

    if (el("schoolName")) {
        el("schoolName").value =
            school.schoolName || school.name || "";
    }

    if (el("schoolAddress")) {
        el("schoolAddress").value =
            school.address || "";
    }

    if (el("schoolEmail")) {
        el("schoolEmail").value =
            school.email || "";
    }

    if (el("schoolPhone")) {
        el("schoolPhone").value =
            school.phone || "";
    }

    if (el("schoolWebsite")) {
        el("schoolWebsite").value =
            school.website || "";
    }

    if (school.logo && el("schoolLogoPreview")) {

        el("schoolLogoPreview").src = school.logo;
        el("schoolLogoPreview").style.display = "block";

        if (el("logoPlaceholder")) {
            el("logoPlaceholder").style.display = "none";
        }

    }

}

function saveSchool() {

    const existing = readData(KEY.school, {});

    existing.schoolName = value("schoolName").trim();
    existing.name = existing.schoolName;
    existing.address = value("schoolAddress").trim();
    existing.email = value("schoolEmail").trim();
    existing.phone = value("schoolPhone").trim();
    existing.website = value("schoolWebsite").trim();

    return saveData(KEY.school, existing);
}

function setupLogoUpload() {

    const logoInput = el("schoolLogo");

    if (!logoInput) return;

    logoInput.addEventListener("change", event => {

        const file = event.target.files[0];

        if (!file) return;

        if (!file.type.startsWith("image/")) {

            notify("Please select a valid image.", "error");
            return;

        }

        if (file.size > 500 * 1024) {

            notify(
                "School logo must be smaller than 500 KB.",
                "error"
            );

            event.target.value = "";
            return;
        }

        const reader = new FileReader();

        reader.onload = () => {

            const school = readData(KEY.school, {});

            school.logo = reader.result;

            if (saveData(KEY.school, school)) {

                if (el("schoolLogoPreview")) {

                    el("schoolLogoPreview").src = reader.result;
                    el("schoolLogoPreview").style.display = "block";

                }

                if (el("logoPlaceholder")) {
                    el("logoPlaceholder").style.display = "none";
                }

                notify("School logo saved.");

            }

        };

        reader.readAsDataURL(file);

    });

}


/* 7. ACADEMIC SESSIONS */

function loadSessions() {

    const sessions = readData(KEY.sessions, []);
    const body = el("academicSessionsBody");

    if (!body) return;

    body.innerHTML = "";

    sessions.forEach((session, index) => {

        const row = document.createElement("tr");

        row.innerHTML = `
            <td>${escapeHTML(session.name)}</td>

            <td>
                ${escapeHTML((session.periods || []).join(", "))}
            </td>

            <td>
                ${session.active ? "Active" : "Inactive"}
            </td>

            <td>

                <button
                    class="small-button"
                    data-session-action="activate"
                    data-index="${index}"
                    type="button">

                    ${session.active ? "Active" : "Set Active"}

                </button>

                <button
                    class="small-button danger"
                    data-session-action="delete"
                    data-index="${index}"
                    type="button">

                    Delete

                </button>

            </td>
        `;

        body.appendChild(row);

    });

}

function addSession(event) {

    event.preventDefault();

    const name = value("newSession").trim();

    const periods = [
        ...document.querySelectorAll(
            'input[name="academicPeriods"]:checked'
        )
    ].map(input => input.value);

    if (!name || periods.length === 0) {

        notify(
            "Enter a session and select at least one term.",
            "error"
        );

        return;
    }

    const sessions = readData(KEY.sessions, []);

    if (sessions.some(item =>
        item.name.toLowerCase() === name.toLowerCase()
    )) {

        notify(
            "This academic session already exists.",
            "error"
        );

        return;
    }

    sessions.push({

        id: Date.now(),
        name,
        periods,
        active: sessions.length === 0,
        createdAt: new Date().toISOString()

    });

    if (saveData(KEY.sessions, sessions)) {

        el("academicSessionForm")?.reset();

        loadSessions();

        notify("Academic session added.");

    }

}

function sessionActions(event) {

    const button = event.target.closest(
        "[data-session-action]"
    );

    if (!button) return;

    const sessions = readData(KEY.sessions, []);
    const index = Number(button.dataset.index);

    if (!sessions[index]) return;

    if (button.dataset.sessionAction === "activate") {

        sessions.forEach((item, i) => {
            item.active = i === index;
        });

        if (saveData(KEY.sessions, sessions)) {

            loadSessions();
            notify("Active session updated.");

        }

    }

    if (button.dataset.sessionAction === "delete") {

        if (!confirm("Remove this session from the settings list?")) {
            return;
        }

        sessions.splice(index, 1);

        if (saveData(KEY.sessions, sessions)) {

            loadSessions();
            notify("Session removed.");

        }

    }

}


/* 8. ASSESSMENT STRUCTURE */

function assessmentValues() {

    return {

        type: value("assessmentType"),

        maximumTotal: Number(value("maximumTotal")),

        ca1Maximum: Number(value("ca1Maximum")),

        ca2Maximum:
            value("assessmentType") === "CA1_EXAM"
                ? 0
                : Number(value("ca2Maximum")),

        examMaximum: Number(value("examMaximum"))

    };

}

function updateAssessmentTotal() {

    const data = assessmentValues();

    const total =
        data.ca1Maximum +
        data.ca2Maximum +
        data.examMaximum;

    setText("assessmentTotalDisplay", total);

    const valid = total === data.maximumTotal;

    setText(
        "assessmentValidation",

        valid
            ? "Assessment structure is valid."
            : `Assessment components total ${total}. Expected ${data.maximumTotal}.`
    );

    if (el("assessmentValidation")) {

        el("assessmentValidation").className =
            valid
                ? "validation-message success"
                : "validation-message error";

    }

    if (el("ca2Maximum")) {

        el("ca2Maximum").disabled =
            data.type === "CA1_EXAM";

        if (data.type === "CA1_EXAM") {
            el("ca2Maximum").value = 0;
        }

    }

}

function loadAssessment() {

    const data = readData(KEY.assessment, {

        type: "CA1_CA2_EXAM",
        maximumTotal: 100,
        ca1Maximum: 20,
        ca2Maximum: 10,
        examMaximum: 70

    });

    if (el("assessmentType")) {
        el("assessmentType").value = data.type;
    }

    if (el("maximumTotal")) {
        el("maximumTotal").value = data.maximumTotal;
    }

    if (el("ca1Maximum")) {
        el("ca1Maximum").value = data.ca1Maximum;
    }

    if (el("ca2Maximum")) {
        el("ca2Maximum").value = data.ca2Maximum;
    }

    if (el("examMaximum")) {
        el("examMaximum").value = data.examMaximum;
    }

    updateAssessmentTotal();

}

function saveAssessment(event) {

    event.preventDefault();

    const data = assessmentValues();

    const total =
        data.ca1Maximum +
        data.ca2Maximum +
        data.examMaximum;

    if (

        data.maximumTotal <= 0 ||
        data.ca1Maximum < 0 ||
        data.ca2Maximum < 0 ||
        data.examMaximum < 0 ||
        total !== data.maximumTotal

    ) {

        notify(
            "Assessment components must equal the maximum total.",
            "error"
        );

        return;
    }

    if (saveData(KEY.assessment, data)) {
        notify("Assessment structure saved.");
    }

}


/* 9. GRADING SYSTEM */

const DEFAULT_GRADES = [

    { grade: "A", min: 70, max: 100, remark: "Excellent" },
    { grade: "B", min: 60, max: 69, remark: "Very Good" },
    { grade: "C", min: 50, max: 59, remark: "Good" },
    { grade: "D", min: 45, max: 49, remark: "Fair" },
    { grade: "E", min: 40, max: 44, remark: "Pass" },
    { grade: "F", min: 0, max: 39, remark: "Fail" }

];

function renderGrades(grades) {

    const body = el("gradingTableBody");

    if (!body) return;

    body.innerHTML = "";

    grades.forEach((grade, index) => {

        const row = document.createElement("tr");

        row.innerHTML = `

            <td>
                <input
                    class="grade-input"
                    data-field="grade"
                    value="${escapeHTML(grade.grade)}">
            </td>

            <td>
                <input
                    class="grade-input"
                    data-field="min"
                    type="number"
                    value="${grade.min}">
            </td>

            <td>
                <input
                    class="grade-input"
                    data-field="max"
                    type="number"
                    value="${grade.max}">
            </td>

            <td>
                <input
                    class="grade-input"
                    data-field="remark"
                    value="${escapeHTML(grade.remark)}">
            </td>

            <td>
                <button
                    class="small-button danger"
                    data-remove-grade="${index}"
                    type="button">

                    Remove

                </button>
            </td>

        `;

        body.appendChild(row);

    });

}

function collectGrades() {

    return [
        ...(el("gradingTableBody")?.querySelectorAll("tr") || [])
    ].map(row => {

        const get = field =>

            row.querySelector(
                `[data-field="${field}"]`
            )?.value ?? "";

        return {

            grade: get("grade").trim(),
            min: Number(get("min")),
            max: Number(get("max")),
            remark: get("remark").trim()

        };

    });

}

function validateGrades(grades) {

    if (!grades.length) {
        return "Add at least one grade.";
    }

    const sorted = [...grades].sort(
        (a, b) => a.min - b.min
    );

    for (const grade of sorted) {

        if (

            !grade.grade ||
            !grade.remark ||
            !Number.isInteger(grade.min) ||
            !Number.isInteger(grade.max) ||
            grade.min < 0 ||
            grade.max > 100 ||
            grade.min > grade.max

        ) {

            return "Check the grade names and score ranges.";

        }

    }

    for (let i = 1; i < sorted.length; i++) {

        if (sorted[i].min <= sorted[i - 1].max) {

            return "Grade ranges must not overlap.";

        }

        if (
            sorted[i].min !== sorted[i - 1].max + 1
        ) {

            return "There must be no gaps between grade ranges.";

        }

    }

    if (
        sorted[0].min !== 0 ||
        sorted[sorted.length - 1].max !== 100
    ) {

        return "Grades must cover the range 0 to 100.";

    }

    return null;

}

function loadGrades() {

    renderGrades(
        readData(KEY.grading, DEFAULT_GRADES)
    );

}

function saveGrades() {

    const grades = collectGrades();
    const error = validateGrades(grades);

    if (error) {

        notify(error, "error");
        return;

    }

    if (saveData(KEY.grading, grades)) {
        notify("Grading system saved.");
    }

}

function addGrade() {

    const grades = collectGrades();

    grades.push({

        grade: "",
        min: 0,
        max: 0,
        remark: ""

    });

    renderGrades(grades);

}

function gradeActions(event) {

    const button = event.target.closest(
        "[data-remove-grade]"
    );

    if (!button) return;

    const grades = collectGrades();

    grades.splice(
        Number(button.dataset.removeGrade),
        1
    );

    renderGrades(grades);

}

function applyGradePreset() {

    if (value("gradingPreset") === "default") {

        renderGrades(DEFAULT_GRADES);

    } else {

        renderGrades([

            { grade: "A", min: 70, max: 100, remark: "Excellent" },
            { grade: "B", min: 60, max: 69, remark: "Very Good" },
            { grade: "C", min: 50, max: 59, remark: "Good" },
            { grade: "D", min: 0, max: 49, remark: "Fail" }

        ]);

    }

}


/* 10. REPORT CARD CONFIGURATION */

const REPORT_OPTIONS = [

    "showSchoolLogo",
    "showSchoolAddress",
    "showAdmissionNumber",
    "showStudentPosition",
    "showClassAverage",
    "showTeacherComment",
    "showHeadComment",
    "showSignatures",
    "showNextResumption"

];

function loadReportSettings() {

    const config = readData(KEY.report, {});

    REPORT_OPTIONS.forEach(id => {

        if (el(id)) {
            el(id).checked = config[id] !== false;
        }

    });

    if (el("reportOrientation")) {

        el("reportOrientation").value =
            config.orientation || "portrait";

    }

}

function saveReportSettings() {

    const config = {};

    REPORT_OPTIONS.forEach(id => {

        if (el(id)) {
            config[id] = el(id).checked;
        }

    });

    config.orientation = value("reportOrientation");

    return saveData(KEY.report, config);

}


/* 11. TEACHER PROFILE */

function loadTeacher() {

    const teacher = readData(KEY.teacher, {});

    if (el("teacherName")) {
        el("teacherName").value = teacher.name || "";
    }

    if (el("teacherEmail")) {
        el("teacherEmail").value = teacher.email || "";
    }

    if (el("teacherPhone")) {
        el("teacherPhone").value = teacher.phone || "";
    }

    if (el("teacherRole")) {
        el("teacherRole").value = teacher.role || "";
    }

}

function saveTeacher() {

    return saveData(KEY.teacher, {

        name: value("teacherName").trim(),
        email: value("teacherEmail").trim(),
        phone: value("teacherPhone").trim(),
        role: value("teacherRole").trim()

    });

}


/* 12. SAVE ALL SETTINGS */

function saveAllSettings() {

    return [

        saveSchool(),
        saveTeacher(),
        saveReportSettings()

    ].every(Boolean);

}


/* 13. BACKUP AND RESTORE */

function collectBackupData() {

    const data = {};

    for (let i = 0; i < localStorage.length; i++) {

        const key = localStorage.key(i);

        if (key?.startsWith("betterResults")) {

            data[key] = localStorage.getItem(key);

        }

    }

    return data;

}

function createBackup() {

    const backup = {

        application: "BETTERRESULTS",
        backupVersion: 1,
        createdAt: new Date().toISOString(),
        data: collectBackupData()

    };

    const blob = new Blob(

        [JSON.stringify(backup, null, 2)],

        { type: "application/json" }

    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download =
        `BetterResults_Backup_${new Date().toISOString().slice(0, 10)}.json`;

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(() => {
        URL.revokeObjectURL(url);
    }, 1000);

    localStorage.setItem(
        KEY.backupTime,
        new Date().toISOString()
    );

    localStorage.setItem(
        "betterResultsBackupStatus",
        "Backup exported successfully"
    );

    updateBackupStatus();

    notify("Backup exported successfully.");

}

function restoreBackup(file) {

    if (!file) return;

    const reader = new FileReader();

    reader.onload = () => {

        try {

            const backup = JSON.parse(reader.result);

            if (

                backup.application !== "BETTERRESULTS" ||
                backup.backupVersion !== 1 ||
                !backup.data ||
                typeof backup.data !== "object"

            ) {

                notify(
                    "Invalid BetterResults backup file.",
                    "error"
                );

                return;

            }

            if (
                !confirm(
                    "Restoring this backup may replace existing data. Continue?"
                )
            ) {
                return;
            }

            // Preserve a copy of the current data before restoring.

            const currentBackup = {

                application: "BETTERRESULTS",
                backupVersion: 1,
                createdAt: new Date().toISOString(),
                data: collectBackupData()

            };

            if (
                !saveData(
                    "betterResultsPreRestoreBackup",
                    currentBackup
                )
            ) {
                return;
            }

            for (
                const [key, rawValue]
                of Object.entries(backup.data)
            ) {

                if (

                    key.startsWith("betterResults") &&
                    typeof rawValue === "string"

                ) {

                    localStorage.setItem(key, rawValue);

                }

            }

            loadAllSettings();
            updateBackupStatus();

            notify("Backup restored successfully.");

        } catch (error) {

            console.error(error);

            notify(
                "Unable to read this backup file.",
                "error"
            );

        }

    };

    reader.readAsText(file);

}

function updateBackupStatus() {

    const time = localStorage.getItem(KEY.backupTime);

    const status = localStorage.getItem(
        "betterResultsBackupStatus"
    );

    setText(
        "backupStatus",
        status || "No backup created"
    );

    if (time) {
        setText("lastSavedTime", formatDate(time));
    }

}


/* 14. LOAD ALL SETTINGS */

function loadAllSettings() {

    loadSchool();
    loadTeacher();
    loadSessions();
    loadAssessment();
    loadGrades();
    loadReportSettings();

    updateLastSaved();
    updateBackupStatus();

}


/* 15. EVENT LISTENERS */

function initialiseEvents() {

    // SCHOOL INFORMATION

    on("schoolInformationForm", "submit", event => {

        event.preventDefault();

        if (saveSchool()) {

            notify("School information saved.");
            autoSaveSettings();

        }

    });

    // TEACHER PROFILE

    on("teacherProfileForm", "submit", event => {

        event.preventDefault();

        if (saveTeacher()) {

            notify("Teacher profile saved.");
            autoSaveSettings();

        }

    });

    // ACADEMIC SESSIONS

    on("academicSessionForm", "submit", addSession);

    on("academicSessionsBody", "click", sessionActions);

    // ASSESSMENT

    on("assessmentForm", "submit", saveAssessment);

    on("assessmentForm", "input", updateAssessmentTotal);

    on("assessmentType", "change", updateAssessmentTotal);

    // GRADING SYSTEM

    on("addGradeBtn", "click", addGrade);

    on("saveGradingBtn", "click", saveGrades);

    on("gradingTableBody", "click", gradeActions);

    on("gradingPreset", "change", applyGradePreset);

    // REPORT CARD

    on("reportConfigurationForm", "submit", event => {

        event.preventDefault();

        if (saveReportSettings()) {
            notify("Report card configuration saved.");
        }

    });

    // BACKUP

    on("createBackupBtn", "click", createBackup);

    on("exportDataBtn", "click", createBackup);

    on("restoreBackupBtn", "click", () => {

        el("importBackupFile")?.click();

    });

    on("importBackupFile", "change", event => {

        restoreBackup(event.target.files[0]);

        event.target.value = "";

    });

    // SCHOOL LOGO

    setupLogoUpload();

    // AUTOMATIC SAVING

    document.querySelectorAll(

        "#schoolInformationForm input, " +
        "#schoolInformationForm textarea, " +
        "#teacherProfileForm input, " +
        "#reportConfigurationForm input, " +
        "#reportConfigurationForm select"

    ).forEach(input => {

        input.addEventListener("input", autoSaveSettings);

        input.addEventListener("change", autoSaveSettings);

    });

}


/* 16. START APPLICATION */

document.addEventListener("DOMContentLoaded", () => {

    initialiseSetupWizard();

    initialiseNavigation();

    loadAllSettings();

    initialiseEvents();

    console.log(
        "BetterResults application loaded successfully."
    );

});
