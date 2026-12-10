"use strict";

/* =====================================================
   BETTERRESULTS PERFORMANCE ANALYTICS
===================================================== */

/* =====================================================
   1. STORAGE CONFIGURATION
===================================================== */

const ANALYTICS_STORAGE = {
    academic: "betterResultsAcademicSetup",
    school: "betterResultsSchoolSetup",
    subjects: "betterResultsSubjects",
    studentsPrefix: "betterResultsStudents_",
    marksPrefix: "betterResultsMarks_",
    processedPrefix: "betterResultsProcessed_",
    historyPrefix: "betterResultsHistory_"
};

const analytics = {
    academic: {},
    school: {},
    students: [],
    subjects: [],
    results: [],
    history: [],
    workspace: "",
    charts: {}
};


/* =====================================================
   2. GENERAL HELPERS
===================================================== */

function element(id) {
    return document.getElementById(id);
}

function readData(key, fallback = null) {
    try {
        const stored = localStorage.getItem(key);
        return stored ? JSON.parse(stored) : fallback;
    } catch (error) {
        console.error("Storage error:", key, error);
        return fallback;
    }
}

function toArray(data) {
    if (Array.isArray(data)) return data;
    if (data && typeof data === "object") return Object.values(data);
    return [];
}

function getValue(object, keys, fallback = null) {
    if (!object || typeof object !== "object") return fallback;

    for (const key of keys) {
        if (
            object[key] !== undefined &&
            object[key] !== null &&
            object[key] !== ""
        ) {
            return object[key];
        }
    }

    return fallback;
}

function toNumber(value) {
    if (value === null || value === undefined || value === "") return null;
    const result = Number(value);
    return Number.isFinite(result) ? result : null;
}

function average(values) {
    const valid = values.filter(value => value !== null);
    if (!valid.length) return null;
    return valid.reduce((total, value) => total + value, 0) / valid.length;
}

function sum(values) {
    const valid = values.filter(value => value !== null);
    if (!valid.length) return null;
    return valid.reduce((total, value) => total + value, 0);
}

function formatNumber(value) {
    return value === null || value === undefined
        ? "—"
        : Number(value).toFixed(2) + "%";
}

function formatScore(value) {
    return value === null || value === undefined
        ? "—"
        : Number(value).toFixed(1);
}

function escapeHTML(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function setText(id, value) {
    const target = element(id);
    if (target) target.textContent = value;
}

function ordinal(n) {
    const mod100 = n % 100;
    if (mod100 >= 11 && mod100 <= 13) return n + "th";
    return n + ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th");
}

/*
   Same workspace rule used by Registration and Marks Entry:
   lower-case, and anything except a-z 0-9 _ - becomes "-".
*/

function makeWorkspaceKey(academic) {
    return [
        academic.session || "default-session",
        academic.term || "default-term",
        academic.className || "default-class"
    ].join("_").toLowerCase().replace(/[^a-z0-9_-]/g, "-");
}


/* =====================================================
   3. LOAD ACADEMIC WORKSPACE
===================================================== */

function loadAcademicWorkspace() {

    analytics.academic = readData(ANALYTICS_STORAGE.academic, {}) || {};

    analytics.school = readData(ANALYTICS_STORAGE.school, {}) || {};

    analytics.workspace = makeWorkspaceKey(analytics.academic);

    let students = toArray(
        readData(ANALYTICS_STORAGE.studentsPrefix + analytics.workspace, [])
    );

    if (!students.length) {
        students = toArray(readData("betterResultsStudents", []));
    }

    analytics.students = students.filter(
        student => student && typeof student === "object"
    );

    /* Subjects may be saved as objects or as plain text */

    analytics.subjects = toArray(readData(ANALYTICS_STORAGE.subjects, []))
        .map((subject, index) => {

            if (typeof subject === "string") {
                return {
                    id: subject.toLowerCase().replace(/\s+/g, "-"),
                    name: subject
                };
            }

            return {
                ...subject,
                id: String(subject.id ?? subject.name ?? index),
                name: subject.name || subject.subjectName || subject.title || ""
            };
        })
        .filter(subject => subject.name);

    analytics.results = loadProcessedResults();

    analytics.history = loadHistoricalResults();

    updateWorkspaceInformation();
}


/* =====================================================
   4. LOAD PROCESSED RESULTS
===================================================== */

function loadProcessedResults() {

    const possibleKeys = [
        ANALYTICS_STORAGE.processedPrefix + analytics.workspace,
        "betterResultsFinalResults_" + analytics.workspace,
        "betterResultsResults_" + analytics.workspace,
        "betterResultsProcessedResults_" + analytics.workspace
    ];

    for (const key of possibleKeys) {

        const stored = readData(key, null);

        if (!stored) continue;

        let records = [];

        if (Array.isArray(stored)) {
            records = stored;
        } else {
            records = toArray(
                getValue(
                    stored,
                    ["students", "results", "records", "processedResults", "studentResults"],
                    []
                )
            );
        }

        if (records.length) return records;
    }

    /* Nothing processed: build from the marks saved in Marks Entry */

    return buildResultsFromMarks();
}

function buildResultsFromMarks() {

    const marks = toArray(
        readData(ANALYTICS_STORAGE.marksPrefix + analytics.workspace, [])
    );

    const byStudent = new Map();

    marks.forEach(record => {

        if (!record || record.studentId === undefined) return;

        /* Incomplete marks have no total and are not treated as zero */

        if (toNumber(record.total) === null) return;

        const id = String(record.studentId);

        if (!byStudent.has(id)) {
            byStudent.set(id, {
                studentId: id,
                admissionNumber: record.admissionNumber || "",
                studentName: record.studentName || "",
                subjects: [],
                rawTotals: []
            });
        }

        const item = byStudent.get(id);

        const percentage = toNumber(record.percentage);

        item.rawTotals.push(Number(record.total));

        item.subjects.push({
            subjectId: record.subjectId,
            subjectName: record.subjectName,
            total: percentage !== null ? percentage : Number(record.total),
            grade: record.grade || "",
            remark: record.remark || ""
        });
    });

    const list = Array.from(byStudent.values());

    list.forEach(item => {
        item.aggregate = sum(item.rawTotals);
        item.average = average(item.subjects.map(subject => subject.total));
        delete item.rawTotals;
    });

    const ranked = [...list].sort((a, b) => b.aggregate - a.aggregate);

    list.forEach(item => {
        item.position = ordinal(
            ranked.findIndex(r => r.aggregate === item.aggregate) + 1
        );
    });

    return list;
}


/* =====================================================
   5. LOAD HISTORICAL RESULTS
===================================================== */

function loadHistoricalResults() {

    const possibleKeys = [
        ANALYTICS_STORAGE.historyPrefix + analytics.workspace,
        "betterResultsPreviousResults_" + analytics.workspace,
        "betterResultsHistoricalResults_" + analytics.workspace
    ];

    for (const key of possibleKeys) {

        const stored = readData(key, null);

        if (!stored) continue;

        const records = Array.isArray(stored)
            ? stored
            : toArray(
                getValue(stored, ["students", "results", "records", "history"], [])
            );

        if (records.length) return records;
    }

    return [];
}


/* =====================================================
   6. WORKSPACE INFORMATION
===================================================== */

function updateWorkspaceInformation() {

    setText(
        "analyticsSession",
        getValue(analytics.academic, ["session", "academicSession", "year"], "—")
    );

    setText(
        "analyticsTerm",
        getValue(analytics.academic, ["term", "academicTerm", "semester"], "—")
    );

    setText(
        "analyticsClass",
        getValue(analytics.academic, ["className", "class", "selectedClass"], "—")
    );

    setText("analyticsStudentCount", analytics.students.length);
}


/* =====================================================
   7. STUDENT HELPERS
===================================================== */

function getStudentId(student) {
    return String(getValue(student, ["id", "studentId", "studentID"], ""));
}

function getStudentName(student) {

    const fullName = getValue(student, ["fullName", "name", "studentName"], "");

    if (fullName) return fullName;

    return [
        getValue(student, ["firstName", "firstname"], ""),
        getValue(student, ["middleName", "middlename"], ""),
        getValue(student, ["lastName", "lastname", "surname"], "")
    ].filter(Boolean).join(" ");
}

function getAdmissionNumber(student) {
    return getValue(
        student,
        ["admissionNumber", "admissionNo", "registrationNumber", "regNo", "studentNumber"],
        "—"
    );
}


/* =====================================================
   8. SUBJECT HELPERS
===================================================== */

function getSubjectId(subject) {
    return String(getValue(subject, ["id", "subjectId", "subjectID", "code"], ""));
}

function getSubjectName(subject) {
    return getValue(subject, ["name", "subjectName", "title", "code"], "Unnamed Subject");
}


/* =====================================================
   9. MATCH PROCESSED STUDENT RECORDS
===================================================== */

function findStudentResult(student, records = analytics.results) {

    const id = getStudentId(student);

    const admission = String(getAdmissionNumber(student));

    return records.find(record => {

        const recordId = String(
            getValue(record, ["studentId", "studentID", "id"], "")
        );

        const recordAdmission = String(
            getValue(
                record,
                ["admissionNumber", "admissionNo", "registrationNumber", "regNo"],
                ""
            )
        );

        return (
            (id && id === recordId) ||
            (admission !== "—" && admission === recordAdmission)
        );

    }) || null;
}


/* =====================================================
   10. SUBJECT RECORD HELPERS
===================================================== */

function getSubjectRecords(studentResult) {

    if (!studentResult) return [];

    return toArray(
        getValue(
            studentResult,
            ["subjects", "subjectResults", "results", "courses", "subjectRecords"],
            []
        )
    );
}

function findSubjectResult(studentResult, subject) {

    const id = getSubjectId(subject);

    const name = String(getSubjectName(subject)).toLowerCase();

    return getSubjectRecords(studentResult).find(record => {

        const recordId = String(
            getValue(record, ["subjectId", "subjectID", "id", "code"], "")
        );

        const recordName = String(
            getValue(record, ["subjectName", "name", "subject", "title"], "")
        ).toLowerCase();

        return (id && id === recordId) || name === recordName;

    }) || null;
}


/* =====================================================
   11. EXTRACT SUBJECT TOTAL
===================================================== */

function getSubjectScore(record) {

    if (!record) return null;

    return toNumber(
        getValue(
            record,
            ["total", "score", "subjectTotal", "finalScore", "percentage"],
            null
        )
    );
}


/* =====================================================
   12. EXTRACT STUDENT AGGREGATE AND AVERAGE
===================================================== */

function getStudentStatistics(student, records = analytics.results) {

    const result = findStudentResult(student, records);

    if (!result) {
        return {
            result: null,
            scores: [],
            aggregate: null,
            average: null,
            position: null,
            failedSubjects: 0,
            passedSubjects: 0
        };
    }

    const subjectRecords = analytics.subjects.map(
        subject => findSubjectResult(result, subject)
    );

    const scores = subjectRecords
        .map(getSubjectScore)
        .filter(score => score !== null);

    let aggregate = toNumber(
        getValue(
            result,
            ["aggregate", "totalAggregate", "grandTotal", "overallTotal"],
            null
        )
    );

    let studentAverage = toNumber(
        getValue(result, ["average", "overallAverage", "averageScore"], null)
    );

    if (aggregate === null && scores.length) aggregate = sum(scores);

    if (studentAverage === null && scores.length) studentAverage = average(scores);

    return {
        result,
        scores,
        aggregate,
        average: studentAverage,
        position: getValue(
            result,
            ["position", "classPosition", "overallPosition", "rank"],
            null
        ),
        passedSubjects: subjectRecords.filter(record => isPassed(record)).length,
        failedSubjects: subjectRecords.filter(record => isFailed(record)).length
    };
}


/* =====================================================
   13. PASS / FAILURE IDENTIFICATION
===================================================== */

function isPassed(record) {

    if (!record) return false;

    const status = String(
        getValue(record, ["status", "resultStatus", "performanceStatus"], "")
    ).toLowerCase();

    if (status === "pass" || status === "passed" || status === "success") {
        return true;
    }

    if (status === "fail" || status === "failed") {
        return false;
    }

    const grade = String(
        getValue(record, ["grade", "letterGrade"], "")
    ).toUpperCase();

    if (grade) {

        if (["F", "FAIL", "FAILED"].includes(grade)) return false;

        if (["A", "B", "C", "D", "E", "PASS"].includes(grade)) return true;
    }

    const score = getSubjectScore(record);

    // BetterResults default grading threshold:
    // 40% is the minimum passing score.
    return score !== null && score >= 40;
}

function isFailed(record) {

    if (!record) return false;

    const status = String(
        getValue(record, ["status", "resultStatus", "performanceStatus"], "")
    ).toLowerCase();

    if (status === "fail" || status === "failed") return true;

    if (status === "pass" || status === "passed" || status === "success") {
        return false;
    }

    const grade = String(
        getValue(record, ["grade", "letterGrade"], "")
    ).toUpperCase();

    if (grade) return ["F", "FAIL", "FAILED"].includes(grade);

    const score = getSubjectScore(record);

    return score !== null && score < 40;
}


/* =====================================================
   14. BUILD COMPLETE CLASS DATA
===================================================== */

function buildClassStatistics() {

    const records = analytics.students.map(student => ({
        student,
        ...getStudentStatistics(student)
    }));

    const processed = records.filter(
        record => record.result && record.average !== null
    );

    return { records, processed };
}


/* =====================================================
   15. CLASS PERFORMANCE ANALYSIS
===================================================== */

function analyseClass() {

    const data = buildClassStatistics();

    const students = data.processed;

    if (!students.length) {
        clearClassMetrics();
        return null;
    }

    const averages = students.map(student => student.average);

    const classAverage = average(averages);

    const highestAverage = Math.max(...averages);

    const lowestAverage = Math.min(...averages);

    const passed = students.filter(student => student.average >= 40).length;

    const failed = students.length - passed;

    const passRate = (passed / students.length) * 100;

    const failureRate = (failed / students.length) * 100;

    setText("classAverage", formatNumber(classAverage));
    setText("highestAverage", formatNumber(highestAverage));
    setText("lowestAverage", formatNumber(lowestAverage));
    setText("passRate", formatNumber(passRate));
    setText("failureRate", formatNumber(failureRate));

    return {
        students,
        classAverage,
        highestAverage,
        lowestAverage,
        passed,
        failed,
        passRate,
        failureRate
    };
}

function clearClassMetrics() {

    [
        "classAverage",
        "highestAverage",
        "lowestAverage",
        "passRate",
        "failureRate"
    ].forEach(id => setText(id, "—"));
}


/* =====================================================
   16. PERFORMANCE DISTRIBUTION
===================================================== */

function analyseDistribution(students) {

    const bands = {
        "Excellent (70–100)": 0,
        "Very Good (60–69)": 0,
        "Good (50–59)": 0,
        "Fair (45–49)": 0,
        "Pass (40–44)": 0,
        "Fail (0–39)": 0
    };

    students.forEach(student => {

        const score = student.average;

        if (score >= 70) {
            bands["Excellent (70–100)"]++;
        } else if (score >= 60) {
            bands["Very Good (60–69)"]++;
        } else if (score >= 50) {
            bands["Good (50–59)"]++;
        } else if (score >= 45) {
            bands["Fair (45–49)"]++;
        } else if (score >= 40) {
            bands["Pass (40–44)"]++;
        } else {
            bands["Fail (0–39)"]++;
        }
    });

    return bands;
}


/* =====================================================
   17. CHART HELPERS
===================================================== */

function destroyChart(name) {

    if (analytics.charts[name]) {
        analytics.charts[name].destroy();
        delete analytics.charts[name];
    }
}

function showChartEmpty(canvasId, emptyId, show) {

    const canvas = element(canvasId);

    const empty = element(emptyId);

    if (canvas) canvas.style.display = show ? "none" : "block";

    if (empty) empty.style.display = show ? "flex" : "none";
}

function chartAvailable() {

    if (typeof Chart === "undefined") {

        updateStatus(
            "Chart.js could not be loaded. Check your internet connection.",
            "error"
        );

        return false;
    }

    return true;
}

/* Match chart text to the page typography */

function styleCharts() {

    if (typeof Chart === "undefined") return;

    Chart.defaults.font.family =
        '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

    Chart.defaults.color = "#52657c";
}


/* =====================================================
   18. CLASS DISTRIBUTION CHART
===================================================== */

function renderDistributionChart(students) {

    const id = "performanceDistributionChart";

    destroyChart("distribution");

    if (!students.length || !chartAvailable()) {
        showChartEmpty(id, "distributionEmpty", true);
        return;
    }

    const distribution = analyseDistribution(students);

    showChartEmpty(id, "distributionEmpty", false);

    analytics.charts.distribution = new Chart(element(id), {
        type: "doughnut",

        data: {
            labels: Object.keys(distribution),

            datasets: [{
                data: Object.values(distribution),

                backgroundColor: [
                    "#1769d2",
                    "#3186df",
                    "#52a3d9",
                    "#e3a83e",
                    "#edc66a",
                    "#d14343"
                ],

                borderWidth: 2,
                borderColor: "#ffffff"
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: "62%",

            plugins: {
                legend: {
                    position: "bottom",

                    labels: {
                        usePointStyle: true,
                        padding: 14,
                        boxWidth: 9,
                        font: { size: 10 }
                    }
                }
            }
        }
    });
}


/* =====================================================
   19. PASS / FAILURE CHART
===================================================== */

function renderPassFailureChart(classData) {

    const id = "passFailureChart";

    destroyChart("passFailure");

    if (!classData || !chartAvailable()) {
        showChartEmpty(id, "passFailureEmpty", true);
        return;
    }

    showChartEmpty(id, "passFailureEmpty", false);

    analytics.charts.passFailure = new Chart(element(id), {
        type: "doughnut",

        data: {
            labels: ["Passed", "Failed"],

            datasets: [{
                data: [classData.passed, classData.failed],

                backgroundColor: ["#16834b", "#d14343"],

                borderWidth: 2,
                borderColor: "#ffffff"
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: "62%",

            plugins: {
                legend: {
                    position: "bottom",

                    labels: {
                        usePointStyle: true,
                        padding: 20
                    }
                }
            }
        }
    });
}


/* =====================================================
   20. SUBJECT ANALYSIS
===================================================== */

function analyseSubjects() {

    const subjectStatistics = [];

    analytics.subjects.forEach(subject => {

        const scores = [];

        let passed = 0;

        let failed = 0;

        analytics.students.forEach(student => {

            const result = findStudentResult(student);

            if (!result) return;

            const record = findSubjectResult(result, subject);

            if (!record) return;

            const score = getSubjectScore(record);

            if (score === null) return;

            scores.push(score);

            if (isPassed(record)) {
                passed++;
            } else if (isFailed(record)) {
                failed++;
            }
        });

        subjectStatistics.push({
            name: getSubjectName(subject),
            average: average(scores),
            highest: scores.length ? Math.max(...scores) : null,
            lowest: scores.length ? Math.min(...scores) : null,
            passed,
            failed,
            available: scores.length
        });
    });

    return subjectStatistics;
}


/* =====================================================
   21. SUBJECT TABLE
===================================================== */

function renderSubjectTable(subjects) {

    const body = element("subjectAnalysisBody");

    if (!body) return;

    if (!subjects.length) {

        body.innerHTML = `
            <tr>
                <td colspan="7" class="empty-row">
                    No subjects available.
                </td>
            </tr>
        `;

        return;
    }

    body.innerHTML = subjects.map((subject, index) => `
        <tr>
            <td>${index + 1}</td>
            <td>${escapeHTML(subject.name)}</td>
            <td>${formatNumber(subject.average)}</td>
            <td>${formatScore(subject.highest)}</td>
            <td>${formatScore(subject.lowest)}</td>
            <td>${subject.passed}</td>
            <td>${subject.failed}</td>
        </tr>
    `).join("");
}


/* =====================================================
   22. SUBJECT AVERAGE CHART
===================================================== */

function renderSubjectChart(subjects) {

    const id = "subjectAverageChart";

    destroyChart("subjects");

    const available = subjects.filter(subject => subject.average !== null);

    if (!available.length || !chartAvailable()) {
        showChartEmpty(id, "subjectChartEmpty", true);
        return;
    }

    showChartEmpty(id, "subjectChartEmpty", false);

    analytics.charts.subjects = new Chart(element(id), {
        type: "bar",

        data: {
            labels: available.map(subject => subject.name),

            datasets: [{
                label: "Subject Average",

                data: available.map(subject => subject.average),

                backgroundColor: "#1769d2",

                borderRadius: 6,

                maxBarThickness: 45
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            indexAxis: "y",

            scales: {

                x: {
                    beginAtZero: true,
                    max: 100,

                    grid: { color: "#edf0f5" },

                    title: {
                        display: true,
                        text: "Average Score (%)"
                    }
                },

                y: {
                    grid: { display: false },

                    ticks: { font: { size: 11 } }
                }
            },

            plugins: {
                legend: { display: false }
            }
        }
    });
}


/* =====================================================
   23. TOP-PERFORMING STUDENTS
===================================================== */

function renderTopStudents(students) {

    const body = element("topStudentsBody");

    if (!body) return;

    const topStudents = [...students]
        .filter(student => student.average !== null)
        .sort((a, b) => b.average - a.average)
        .slice(0, 10);

    if (!topStudents.length) {

        body.innerHTML = `
            <tr>
                <td colspan="5" class="empty-row">
                    No processed student results available.
                </td>
            </tr>
        `;

        return;
    }

    body.innerHTML = topStudents.map((student, index) => {

        const position = student.position || (index + 1);

        return `
            <tr>
                <td>${escapeHTML(position)}</td>
                <td>${escapeHTML(getStudentName(student.student))}</td>
                <td>${escapeHTML(getAdmissionNumber(student.student))}</td>
                <td>${formatScore(student.aggregate)}</td>
                <td>${formatNumber(student.average)}</td>
            </tr>
        `;

    }).join("");
}


/* =====================================================
   24. STUDENTS REQUIRING ACADEMIC SUPPORT
===================================================== */

function renderSupportStudents(students) {

    const body = element("supportStudentsBody");

    if (!body) return;

    const supportStudents = students.filter(student =>
        student.average !== null &&
        (student.average < 50 || student.failedSubjects > 0)
    ).sort((a, b) => a.average - b.average);

    if (!supportStudents.length) {

        body.innerHTML = `
            <tr>
                <td colspan="6" class="empty-row">
                    No students currently meet the academic
                    support criteria, or processed records
                    are unavailable.
                </td>
            </tr>
        `;

        return;
    }

    body.innerHTML = supportStudents.map((student, index) => {

        const status = student.average < 40
            ? "Priority Support"
            : student.failedSubjects > 0
                ? "Subject Support"
                : "Monitor Progress";

        const badgeClass = student.average < 40
            ? "status-danger"
            : student.failedSubjects > 0
                ? "status-warning"
                : "status-neutral";

        return `
            <tr>
                <td>${index + 1}</td>
                <td>${escapeHTML(getStudentName(student.student))}</td>
                <td>${escapeHTML(getAdmissionNumber(student.student))}</td>
                <td>${formatNumber(student.average)}</td>
                <td>${student.failedSubjects}</td>
                <td>
                    <span class="status-badge ${badgeClass}">
                        ${status}
                    </span>
                </td>
            </tr>
        `;

    }).join("");
}


/* =====================================================
   25. STUDENT IMPROVEMENT
===================================================== */

function renderImprovement(students) {

    const body = element("improvementStudentsBody");

    if (!body) return;

    if (!analytics.history.length) {

        body.innerHTML = `
            <tr>
                <td colspan="6" class="empty-row">
                    Historical academic records are not available.
                    Improvement analysis will appear when previous
                    term results have been saved.
                </td>
            </tr>
        `;

        destroyChart("improvement");

        showChartEmpty("studentImprovementChart", "improvementChartEmpty", true);

        return;
    }

    const comparisons = [];

    students.forEach(current => {

        const previous = findStudentResult(current.student, analytics.history);

        if (!previous) return;

        const previousStats = getStudentStatistics(
            current.student,
            analytics.history
        );

        if (previousStats.average === null || current.average === null) return;

        comparisons.push({
            student: current.student,
            previousAverage: previousStats.average,
            currentAverage: current.average,
            difference: current.average - previousStats.average
        });
    });

    if (!comparisons.length) {

        body.innerHTML = `
            <tr>
                <td colspan="6" class="empty-row">
                    No matching historical student records
                    are available for comparison.
                </td>
            </tr>
        `;

        destroyChart("improvement");

        showChartEmpty("studentImprovementChart", "improvementChartEmpty", true);

        return;
    }

    body.innerHTML = comparisons.map((record, index) => {

        const improved = record.difference > 0;

        const declined = record.difference < 0;

        const trend = improved ? "Improved" : declined ? "Declined" : "No Change";

        const trendClass = improved
            ? "trend-improved"
            : declined
                ? "trend-declined"
                : "trend-stable";

        const sign = record.difference > 0 ? "+" : "";

        return `
            <tr>
                <td>${index + 1}</td>
                <td>${escapeHTML(getStudentName(record.student))}</td>
                <td>${formatNumber(record.previousAverage)}</td>
                <td>${formatNumber(record.currentAverage)}</td>
                <td class="${trendClass}">
                    ${sign}${record.difference.toFixed(2)}%
                </td>
                <td class="${trendClass}">
                    ${trend}
                </td>
            </tr>
        `;

    }).join("");

    renderImprovementChart(comparisons);
}


/* =====================================================
   26. IMPROVEMENT CHART
===================================================== */

function renderImprovementChart(comparisons) {

    const id = "studentImprovementChart";

    destroyChart("improvement");

    if (!comparisons.length || !chartAvailable()) {
        showChartEmpty(id, "improvementChartEmpty", true);
        return;
    }

    showChartEmpty(id, "improvementChartEmpty", false);

    const limited = comparisons.slice(0, 15);

    analytics.charts.improvement = new Chart(element(id), {
        type: "bar",

        data: {
            labels: limited.map(record => getStudentName(record.student)),

            datasets: [
                {
                    label: "Previous Average",
                    data: limited.map(record => record.previousAverage),
                    backgroundColor: "#a8b5c7",
                    borderRadius: 5
                },
                {
                    label: "Current Average",
                    data: limited.map(record => record.currentAverage),
                    backgroundColor: "#1769d2",
                    borderRadius: 5
                }
            ]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            scales: {
                y: {
                    beginAtZero: true,
                    max: 100,
                    grid: { color: "#edf0f5" }
                },

                x: {
                    grid: { display: false }
                }
            },

            plugins: {
                legend: { position: "bottom" }
            }
        }
    });
}


/* =====================================================
   27. UPDATE STATUS MESSAGE
===================================================== */

function updateStatus(message, type = "") {

    const status = element("analyticsStatus");

    if (!status) return;

    status.textContent = message;

    status.className = "analytics-status";

    if (type) status.classList.add(type);
}


/* =====================================================
   28. RUN ALL ANALYTICS
===================================================== */

function runPerformanceAnalytics() {

    loadAcademicWorkspace();

    if (!analytics.students.length) {

        updateStatus(
            "No registered students were found for this academic class.",
            "warning"
        );

        clearClassMetrics();
        renderDistributionChart([]);
        renderPassFailureChart(null);
        renderSubjectTable([]);
        renderSubjectChart([]);
        renderTopStudents([]);
        renderSupportStudents([]);
        renderImprovement([]);

        return;
    }

    if (!analytics.results.length) {

        updateStatus(
            "No marks or processed results were found. Enter student marks before viewing performance analytics.",
            "warning"
        );

        clearClassMetrics();
        renderDistributionChart([]);
        renderPassFailureChart(null);
        renderSubjectTable([]);
        renderSubjectChart([]);
        renderTopStudents([]);
        renderSupportStudents([]);
        renderImprovement([]);

        return;
    }

    const classData = analyseClass();

    if (!classData) {

        updateStatus(
            "Result records were found, but no usable student averages could be identified. Check the result data structure.",
            "warning"
        );

        renderDistributionChart([]);
        renderPassFailureChart(null);
        renderSubjectTable([]);
        renderSubjectChart([]);
        renderTopStudents([]);
        renderSupportStudents([]);
        renderImprovement([]);

        return;
    }

    const subjectData = analyseSubjects();

    renderDistributionChart(classData.students);
    renderPassFailureChart(classData);
    renderSubjectTable(subjectData);
    renderSubjectChart(subjectData);
    renderTopStudents(classData.students);
    renderSupportStudents(classData.students);
    renderImprovement(classData.students);

    const unprocessed = analytics.students.length - classData.students.length;

    updateStatus(
        `Analytics updated successfully. ${classData.students.length} of ${analytics.students.length} students have usable results.` +
        (
            unprocessed > 0
                ? ` ${unprocessed} student record(s) are unavailable or incomplete.`
                : ""
        ),
        unprocessed > 0 ? "warning" : "success"
    );
}


/* =====================================================
   29. REFRESH BUTTON
===================================================== */

function initialiseAnalyticsEvents() {

    const refreshButton = element("refreshAnalytics");

    if (!refreshButton) return;

    refreshButton.addEventListener("click", () => {

        /* Brief loading feedback so the refresh is noticeable */

        refreshButton.disabled = true;
        refreshButton.classList.add("is-busy");

        const status = element("analyticsStatus");

        if (status) {
            status.textContent = "Refreshing academic performance data...";
            status.className = "analytics-status is-loading";
        }

        setTimeout(() => {

            runPerformanceAnalytics();

            refreshButton.disabled = false;
            refreshButton.classList.remove("is-busy");

        }, 350);
    });
}


/* =====================================================
   30. INITIALISE
===================================================== */

document.addEventListener("DOMContentLoaded", function () {

    styleCharts();

    initialiseAnalyticsEvents();

    runPerformanceAnalytics();

    console.log("BetterResults Performance Analytics initialized.");
});
