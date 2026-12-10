/* =====================================================
   BETTERRESULTS — STUDENT BROADSHEET & CLASS MASTER SHEET
   Complete JS. Page chrome keeps brand colour.
   Only .print-area (sheet + PDF) is recoloured.
   ===================================================== */
"use strict";

const STORAGE_KEYS = {
  academic: "betterResultsAcademicSetup",
  school: "betterResultsSchoolSetup",
  subjects: "betterResultsSubjects",
  processedPrefix: "betterResultsProcessed_",
  studentsPrefix: "betterResultsStudents_",
  marksPrefix: "betterResultsMarks_"
};

const app = {
  academic: {}, school: {}, students: [], subjects: [],
  processedResults: [], marks: [], results: [],
  selectedStudent: null, workspace: "", documentType: "student",
  view: { summary: [], teacher: "", head: "" },
  theme: { primary: "#142B55", accent: "#2563EB" }
};

const GRADES = [[70,"A"],[60,"B"],[50,"C"],[45,"D"],[40,"E"],[0,"F"]];

/* ---------- helpers ---------- */
const get  = id => document.getElementById(id);
const isObj = o => o && typeof o === "object" && !Array.isArray(o);
const norm  = v => String(v ?? "").trim().toLowerCase();

function readStorage(key, fallback = null) {
  try {
    const s = localStorage.getItem(key);
    return s !== null ? JSON.parse(s) : fallback;
  } catch (e) { console.error("Storage error:", key, e); return fallback; }
}
function array(d) {
  if (Array.isArray(d)) return d;
  if (isObj(d)) return Object.values(d);
  return [];
}
function value(object, keys, fallback = "") {
  if (!object || typeof object !== "object") return fallback;
  for (const k of keys) {
    if (object[k] !== undefined && object[k] !== null && object[k] !== "") return object[k];
  }
  return fallback;
}
function number(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
function displayNumber(v) {
  const n = number(v);
  if (n === null) return "—";
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
function safeText(t) {
  return String(t ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
function showMessage(id, msg, type = "warning") {
  const el = get(id);
  if (!el) return;
  el.textContent = msg;
  el.className = "validation-message " + type;
}
function ordinal(n) {
  const m = n % 100;
  if (m >= 11 && m <= 13) return n + "th";
  return n + ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th");
}
function gradeFor(total) {
  if (total === null) return "";
  return (GRADES.find(g => total >= g[0]) || [0, ""])[1];
}
function makeWorkspaceKey(a) {
  return [a.session || "default-session", a.term || "default-term", a.className || "default-class"]
    .join("").toLowerCase().replace(/[^a-z0-9-]/g, "-");
}

/* ---------- load workspace ---------- */
function loadWorkspace() {
  app.academic = readStorage(STORAGE_KEYS.academic, {}) || {};
  app.school   = readStorage(STORAGE_KEYS.school, {}) || {};
  app.workspace = makeWorkspaceKey(app.academic);

  let students = array(readStorage(STORAGE_KEYS.studentsPrefix + app.workspace, []));
  if (!students.length) students = array(readStorage("betterResultsStudents", []));
  app.students = students.filter(isObj);

  app.subjects = array(readStorage(STORAGE_KEYS.subjects, []))
    .map((s, i) => typeof s === "string"
      ? { id: s.toLowerCase().replace(/\s+/g, "-"), name: s }
      : { ...s, id: String(s.id ?? s.name ?? i), name: s.name || s.subjectName || s.title || "" })
    .filter(s => s.name);

  app.processedResults = loadProcessedResults();
  app.marks = loadMarks();
  app.results = app.students.map(buildStudentResult);
  assignPositions(app.results);
  updateWorkspace();
}

function loadProcessedResults() {
  const keys = [
    STORAGE_KEYS.processedPrefix + app.workspace,
    "betterResultsFinalResults_" + app.workspace,
    "betterResultsResults_" + app.workspace,
    "betterResultsProcessedResults_" + app.workspace
  ];
  for (const key of keys) {
    const stored = readStorage(key, null);
    if (!stored) continue;
    const list = Array.isArray(stored) ? stored
      : array(value(stored, ["students", "results", "records", "processedResults", "studentResults"], []));
    if (list.length) return list;
  }
  return [];
}

/* ---------- raw marks ---------- */
function loadMarks() {
  let data = readStorage(STORAGE_KEYS.marksPrefix + app.workspace, null);
  if (!data) {
    const keys = Object.keys(localStorage).filter(k => k.startsWith(STORAGE_KEYS.marksPrefix));
    const match = keys.find(k => k.toLowerCase() === (STORAGE_KEYS.marksPrefix + app.workspace).toLowerCase())
      || (keys.length === 1 ? keys[0] : null);
    if (match) data = readStorage(match, null);
  }
  const out = [];
  flattenMarks(data, out);
  return out;
}
function isScoreLike(o) {
  return Object.keys(o).some(k => /^(ca\d?|exam|total|test\d|score|scores)/i.test(k));
}
function flattenMarks(node, out, ctx = {}) {
  if (Array.isArray(node)) { node.forEach(n => flattenMarks(n, out, ctx)); return; }
  if (!isObj(node)) return;

  const sid     = value(node, ["studentId", "studentID"], ctx.studentId);
  const adm     = value(node, ["admissionNumber", "admissionNo", "regNo"], ctx.admission);
  const subId   = value(node, ["subjectId", "subjectID"], ctx.subjectId);
  const subName = value(node, ["subjectName", "subject"], ctx.subjectName);

  if (((sid !== undefined && sid !== "") || adm) && (subId || subName) && isScoreLike(node)) {
    out.push({ studentId: sid, admission: adm, subjectId: subId, subjectName: subName, data: node });
    return;
  }

  Object.entries(node).forEach(([k, v]) => {
    if (!v || typeof v !== "object") return;
    const c = { studentId: sid, admission: adm, subjectId: subId, subjectName: subName };
    if (c.studentId === undefined || c.studentId === "") c.studentId = k;
    else if (!c.subjectId && !c.subjectName) c.subjectId = k;
    flattenMarks(v, out, c);
  });
}

/* ---------- workspace display ---------- */
function updateWorkspace() {
  const info = {
    academicSession: value(app.academic, ["session", "academicSession", "year"], "—"),
    academicTerm:    value(app.academic, ["term", "academicTerm", "semester"], "—"),
    academicClass:   value(app.academic, ["className", "class", "selectedClass"], "—"),
    masterStudentCount:        app.students.length,
    masterStudentCountDisplay: app.students.length,
    masterSubjectCount:        app.subjects.length
  };
  Object.entries(info).forEach(([id, c]) => {
    const el = get(id);
    if (el) el.textContent = c;
  });
}

/* ---------- student / subject info ---------- */
const studentId       = s => String(value(s, ["id", "studentId", "studentID"], ""));
const admissionNumber = s => value(s, ["admissionNumber", "admissionNo", "registrationNumber", "regNo", "studentNumber"], "—");
const subjectId       = s => String(value(s, ["id", "subjectId", "subjectID", "code"], ""));
const subjectName     = s => value(s, ["name", "subjectName", "title", "code"], "Unnamed Subject");

function studentName(s) {
  const full = value(s, ["fullName", "name", "studentName"], "");
  if (full) return full;
  return [
    value(s, ["firstName", "firstname"], ""),
    value(s, ["middleName", "middlename"], ""),
    value(s, ["lastName", "lastname", "surname"], "")
  ].filter(Boolean).join(" ");
}

function populateStudentDropdown() {
  const select = get("studentSelect");
  if (!select) return;
  if (!app.students.length) {
    select.innerHTML = `<option value="">No registered students found</option>`;
    return;
  }
  select.innerHTML = `<option value="">Choose a student</option>`;
  app.students.forEach(s => {
    const o = document.createElement("option");
    o.value = studentId(s);
    o.textContent = studentName(s) + " (" + admissionNumber(s) + ")";
    select.appendChild(o);
  });
}

/* ---------- matching ---------- */
function matchesStudent(student, id, adm) {
  const sid = studentId(student), sadm = norm(admissionNumber(student));
  return (sid && id !== undefined && id !== "" && String(id) === sid)
    || (sadm && sadm !== "—" && adm && norm(adm) === sadm);
}
function findProcessedStudent(student) {
  return app.processedResults.find(r => matchesStudent(student,
    value(r, ["studentId", "studentID", "id"], ""),
    value(r, ["admissionNumber", "admissionNo", "registrationNumber", "regNo"], ""))) || null;
}
function subjectRecords(result) {
  return result ? array(value(result, ["subjects", "subjectResults", "results", "courses", "subjectRecords"], [])) : [];
}
function matchesSubject(subject, id, name) {
  return (id !== undefined && id !== "" && String(id) === subjectId(subject))
    || (name && norm(name) === norm(subjectName(subject)));
}
function findSubjectRecord(result, subject) {
  return subjectRecords(result).find(r => matchesSubject(subject,
    value(r, ["subjectId", "subjectID", "id", "code"], ""),
    value(r, ["subjectName", "name", "subject", "title"], ""))) || null;
}
function findMarksRecord(student, subject) {
  const m = app.marks.find(m => matchesStudent(student, m.studentId, m.admission)
    && matchesSubject(subject, m.subjectId, m.subjectName));
  return m ? m.data : null;
}

/* ---------- extract CA / Exam / Total ---------- */
const CA1_KEYS  = ["ca1","CA1","firstCA","assessment1","test1","ca","CA","caScore","continuousAssessment"];
const CA2_KEYS  = ["ca2","CA2","secondCA","assessment2","test2"];
const EXAM_KEYS = ["exam","Exam","examScore","examination","examMark"];
const TOTAL_KEYS = ["total","subjectTotal","finalScore","totalScore","score"];

function pickNum(sources, keys) {
  for (const src of sources) for (const k of keys) {
    const n = number(src[k]);
    if (n !== null) return n;
  }
  return null;
}
function extractScores(record) {
  const empty = { ca1: null, ca2: null, exam: null, total: null, grade: "", remark: "" };
  if (!isObj(record)) return empty;
  const sources = [record, record.scores, record.assessments, record.components].filter(isObj);
  return {
    ca1:    pickNum(sources, CA1_KEYS),
    ca2:    pickNum(sources, CA2_KEYS),
    exam:   pickNum(sources, EXAM_KEYS),
    total:  pickNum(sources, TOTAL_KEYS),
    grade:  String(value(record, ["grade", "letterGrade"], "")),
    remark: String(value(record, ["remark", "remarks", "comment"], ""))
  };
}

/* ---------- build result ---------- */
function buildStudentResult(student) {
  const processed = findProcessedStudent(student);

  const rows = app.subjects.map(subject => {
    const pRec = findSubjectRecord(processed, subject);
    const mRec = findMarksRecord(student, subject);
    const a = extractScores(pRec), b = extractScores(mRec);
    const pick = f => (a[f] !== null && a[f] !== "")
      ? a[f]
      : ((b[f] !== null && b[f] !== "") ? b[f] : ((f === "grade" || f === "remark") ? "" : null));

    const row = {
      subjectName: subjectName(subject),
      ca1: pick("ca1"), ca2: pick("ca2"), exam: pick("exam"),
      total: pick("total"), grade: pick("grade"), remark: pick("remark"),
      available: Boolean(pRec || mRec)
    };
    if (row.total === null && (row.ca1 !== null || row.ca2 !== null || row.exam !== null)) {
      row.total = (row.ca1 || 0) + (row.ca2 || 0) + (row.exam || 0);
    }
    if (!row.grade) row.grade = gradeFor(row.total);
    return row;
  });

  const scored = rows.filter(r => r.total !== null);
  const aggregate = number(value(processed, ["aggregate","totalAggregate","grandTotal","overallTotal"], null))
    ?? (scored.length ? scored.reduce((s, r) => s + r.total, 0) : null);
  const average = number(value(processed, ["average","overallAverage","averageScore","percentage"], null))
    ?? (scored.length ? scored.reduce((s, r) => s + r.total, 0) / scored.length : null);

  return {
    student, processed, subjects: rows, aggregate, average,
    hasMarks: scored.length > 0 || rows.some(r => r.available),
    position: value(processed, ["position","classPosition","overallPosition","rank"], ""),
    teacherComment: value(processed, ["teacherComment","classTeacherComment"], ""),
    headComment:    value(processed, ["headComment","headTeacherComment","principalComment"], ""),
    missingSubjects: rows.filter(r => !r.available).length
  };
}

function assignPositions(list) {
  const ranked = list.filter(r => r.aggregate !== null);
  list.forEach(r => {
    if (r.position || r.aggregate === null) return;
    r.position = ordinal(1 + ranked.filter(o => o.aggregate > r.aggregate).length);
  });
}
const resultFor = student => app.results.find(r => r.student === student) || buildStudentResult(student);

/* ---------- select student ---------- */
function selectStudent() {
  const select = get("studentSelect");
  app.selectedStudent = select && select.value
    ? app.students.find(s => studentId(s) === select.value) || null : null;
  updateSelectedStudentInformation();
}
function updateSelectedStudentInformation() {
  const s = app.selectedStudent;
  const sn = get("selectedStudentName"), an = get("selectedAdmissionNumber"), st = get("selectedResultStatus");
  if (sn) sn.textContent = s ? studentName(s) : "—";
  if (an) an.textContent = s ? admissionNumber(s) : "—";
  if (st) st.textContent = !s ? "Not selected"
    : (resultFor(s).hasMarks ? "Marks available" : "No marks entered");
}

/* ---------- school / academic ---------- */
function updateSchoolInformation() {
  const school = app.school;
  get("printSchoolName").textContent    = value(school, ["schoolName","name","institutionName"], "School Name");
  get("printSchoolAddress").textContent = value(school, ["address","schoolAddress"], "");
  get("printSchoolContact").textContent = value(school, ["phone","contact","phoneNumber","email"], "");
  const logo = value(school, ["logo","schoolLogo","logoUrl"], "");
  const img  = get("printSchoolLogo");
  if (logo) {
    img.src = logo; img.hidden = false;
    img.onerror = function () { this.hidden = true; };
  } else {
    img.hidden = true; img.removeAttribute("src");
  }
}
function academicInfo() {
  return {
    session:   value(app.academic, ["session","academicSession","year"], "—"),
    term:      value(app.academic, ["term","academicTerm","semester"], "—"),
    className: value(app.academic, ["className","class","selectedClass"], "—")
  };
}
function updatePrintAcademicInformation() {
  const a = academicInfo();
  get("printAcademicInformation").textContent =
    `Session: ${a.session} | Term: ${a.term} | Class: ${a.className}`;
}
function renderSummary(items) {
  app.view.summary = items;
  get("printSummary").innerHTML = items.map(i =>
    `<div class="print-summary-item"><span>${safeText(i.label)}</span><strong>${safeText(i.value)}</strong></div>`
  ).join("");
}
function setComments(teacher, head) {
  app.view.teacher = teacher || "";
  app.view.head    = head    || "";
  get("printTeacherComment").textContent = teacher || "—";
  get("printHeadComment").textContent    = head    || "—";
}

/* ---------- render: student ---------- */
function renderIndividualStudent() {
  const student = app.selectedStudent;
  if (!student) { showMessage("studentValidation", "Please select a student first.", "warning"); return false; }
  if (!app.subjects.length) { showMessage("studentValidation", "No subjects were found. Add subjects in the academic setup first.", "error"); return false; }

  const r = resultFor(student);
  if (!r.hasMarks) { showMessage("studentValidation", "No marks have been entered for this student yet. Enter marks first.", "error"); return false; }
  if (r.missingSubjects > 0)
    showMessage("studentValidation", `${r.missingSubjects} subject result(s) are missing.`, "warning");
  else
    showMessage("studentValidation", "Student academic record loaded successfully.", "success");

  const showCA2 = r.subjects.some(s => s.ca2 !== null);
  get("previewTitle").textContent       = "Student Broadsheet";
  get("printDocumentName").textContent  = "INDIVIDUAL STUDENT BROADSHEET";
  get("printStudentInformation").style.display = "grid";
  get("printStudentName").textContent   = studentName(student);
  get("printAdmissionNumber").textContent = admissionNumber(student);
  get("printStudentClass").textContent  = academicInfo().className;

  get("printTableHead").innerHTML =
    `<tr><th>S/N</th><th>Subject</th><th>${showCA2 ? "CA1" : "CA"}</th>${showCA2 ? "<th>CA2</th>" : ""}<th>Exam</th><th>Total</th><th>Grade</th><th>Remark</th></tr>`;

  get("printTableBody").innerHTML = r.subjects.map((s, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${safeText(s.subjectName)}</td>
      <td>${displayNumber(s.ca1)}</td>
      ${showCA2 ? `<td>${displayNumber(s.ca2)}</td>` : ""}
      <td>${displayNumber(s.exam)}</td>
      <td class="cell-total">${displayNumber(s.total)}</td>
      <td>${safeText(s.grade || "—")}</td>
      <td>${safeText(s.remark || "—")}</td>
    </tr>`).join("");

  renderSummary([
    { label: "Aggregate", value: displayNumber(r.aggregate) },
    { label: "Average", value: r.average === null ? "—" : displayNumber(r.average) + "%" },
    { label: "Position", value: r.position || "—" },
    { label: "Total Subjects", value: app.subjects.length }
  ]);
  setComments(r.teacherComment, r.headComment);
  get("printComments").style.display = "grid";
  return true;
}

/* ---------- render: master ---------- */
function renderMasterSheet() {
  if (!app.students.length) { showMessage("masterValidation", "No registered students were found.", "error"); return false; }
  if (!app.subjects.length) { showMessage("masterValidation", "No subjects were found. Add subjects in the academic setup first.", "error"); return false; }

  const records = app.results;
  const incomplete = records.filter(r => !r.hasMarks || r.missingSubjects > 0);
  if (incomplete.length)
    showMessage("masterValidation", `${incomplete.length} student record(s) are incomplete. Missing results appear as dashes.`, "warning");
  else
    showMessage("masterValidation", "Class master sheet loaded successfully.", "success");

  get("previewTitle").textContent      = "Class Master Sheet";
  get("printDocumentName").textContent = "CLASS MASTER SHEET";
  get("printStudentInformation").style.display = "none";

  let head1 = `<tr><th rowspan="2">S/N</th><th rowspan="2">Student Name</th><th rowspan="2">Admission No.</th>`;
  app.subjects.forEach(s => { head1 += `<th colspan="3">${safeText(subjectName(s))}</th>`; });
  head1 += `<th rowspan="2">Aggregate</th><th rowspan="2">Average</th><th rowspan="2">Position</th></tr><tr>`;
  app.subjects.forEach(() => { head1 += `<th>CA</th><th>Exam</th><th>Total</th>`; });
  get("printTableHead").innerHTML = head1 + `</tr>`;

  get("printTableBody").innerHTML = records.map((r, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${safeText(studentName(r.student))}</td>
      <td>${safeText(admissionNumber(r.student))}</td>
      ${r.subjects.map(s => {
        const ca = (s.ca1 !== null || s.ca2 !== null) ? (s.ca1 || 0) + (s.ca2 || 0) : null;
        return `<td>${displayNumber(ca)}</td><td>${displayNumber(s.exam)}</td><td class="cell-total">${displayNumber(s.total)}</td>`;
      }).join("")}
      <td>${displayNumber(r.aggregate)}</td>
      <td>${displayNumber(r.average)}</td>
      <td>${safeText(r.position || "—")}</td>
    </tr>`).join("");

  renderSummary([
    { label: "Total Students", value: app.students.length },
    { label: "Total Subjects", value: app.subjects.length },
    { label: "Students With Marks", value: records.filter(r => r.hasMarks).length },
    { label: "Incomplete Records", value: incomplete.length }
  ]);
  setComments("", "");
  get("printComments").style.display = "none";
  return true;
}

/* ---------- preview / print ---------- */
function renderCurrent() {
  return app.documentType === "student" ? renderIndividualStudent() : renderMasterSheet();
}
function setPageOrientation() {
  const o = app.documentType === "student" ? "portrait" : "landscape";
  get("pageStyle").textContent = `@media print { @page { size: A4 ${o}; margin: 10mm; } }`;
}
function openPreview(type) {
  loadWorkspace();
  if (app.selectedStudent) {
    app.selectedStudent = app.students.find(s => studentId(s) === studentId(app.selectedStudent)) || null;
  }
  app.documentType = type;
  updateSchoolInformation();
  updatePrintAcademicInformation();
  setPageOrientation();
  if (!renderCurrent()) return false;
  const p = get("documentPreview");
  p.hidden = false;
  p.scrollIntoView({ behavior: "smooth", block: "start" });
  return true;
}
function closePreview() { get("documentPreview").hidden = true; }
function printPDF() {
  if (!renderCurrent()) return;
  setPageOrientation();
  window.print();
}

/* =====================================================
   REAL PDF DOWNLOAD (jsPDF + AutoTable)
   ===================================================== */
function logoData() {
  const img = get("printSchoolLogo");
  if (!img || img.hidden || !img.complete || !img.naturalWidth) return null;
  try {
    const c = document.createElement("canvas");
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext("2d").drawImage(img, 0, 0);
    return c.toDataURL("image/png");
  } catch (e) { return null; }
}

function downloadPDF() {
  if (!renderCurrent()) return;

  if (!window.jspdf || !window.jspdf.jsPDF) {
    showMessage(app.documentType === "student" ? "studentValidation" : "masterValidation",
      "PDF engine could not load (check your internet connection). Opening print dialog instead — choose 'Save as PDF'.", "warning");
    setPageOrientation();
    window.print();
    return;
  }

  const isStudent = app.documentType === "student";
  const doc = new window.jspdf.jsPDF({
    orientation: isStudent ? "portrait" : "landscape",
    unit: "mm", format: "a4"
  });

  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 12;
  const T = themeRGB();
  const NAVY = T.primary;
  const a = academicInfo();
  let y = 16;

  /* School header */
  const logo = logoData();
  if (logo) { try { doc.addImage(logo, "PNG", M, 8, 20, 20); } catch (e) {} }

  doc.setFont("helvetica", "bold").setFontSize(17).setTextColor(...NAVY);
  doc.text(get("printSchoolName").textContent.toUpperCase(), W / 2, y, { align: "center" });
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(90, 100, 115);
  doc.text(get("printSchoolAddress").textContent, W / 2, y + 6, { align: "center" });
  doc.text(get("printSchoolContact").textContent, W / 2, y + 10.5, { align: "center" });

  doc.setDrawColor(...NAVY).setLineWidth(0.8).line(M, 31, W - M, 31);
  doc.setDrawColor(...T.accent).setLineWidth(0.4).line(M, 32.4, W - M, 32.4);

  doc.setFont("helvetica", "bold").setFontSize(12).setTextColor(...NAVY);
  doc.text(get("printDocumentName").textContent, W / 2, 40, { align: "center" });
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(90, 100, 115);
  doc.text(`Session: ${a.session} | Term: ${a.term} | Class: ${a.className}`, W / 2, 45, { align: "center" });

  let startY = 50;

  if (isStudent) {
    doc.setFillColor(...T.tint).setDrawColor(220, 227, 237)
       .roundedRect(M, 49, W - 2 * M, 11, 1.5, 1.5, "FD");
    doc.setFontSize(9).setTextColor(...NAVY);
    const cols = [
      ["Student Name: ", get("printStudentName").textContent],
      ["Admission No: ", get("printAdmissionNumber").textContent],
      ["Class: ",        get("printStudentClass").textContent]
    ];
    const cw = (W - 2 * M) / 3;
    cols.forEach((c, i) => {
      doc.setFont("helvetica", "bold").text(c[0], M + 3 + i * cw, 55.5);
      const lw = doc.getTextWidth(c[0]);
      doc.setFont("helvetica", "normal").setTextColor(30, 41, 59)
         .text(String(c[1]), M + 3 + i * cw + lw, 55.5, { maxWidth: cw - lw - 4 });
      doc.setTextColor(...NAVY);
    });
    startY = 65;
  }

  /* Main table */
  const table = get("academicPrintTable");
  const lastCol = table.querySelector("thead tr").children.length - 1;
  doc.autoTable({
    html: table, startY, theme: "grid",
    margin: { left: M, right: M, bottom: 18 },
    styles: {
      fontSize: isStudent ? 9 : 7,
      cellPadding: isStudent ? 2.6 : 1.4,
      halign: "center", valign: "middle",
      lineColor: [203, 213, 225], lineWidth: 0.2, textColor: [17, 24, 39]
    },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    didParseCell: d => {
      if (d.section === "body") {
        if (d.column.index === 1) { d.cell.styles.halign = "left"; d.cell.styles.fontStyle = "bold"; }
        if (isStudent && d.column.index === lastCol) d.cell.styles.halign = "left";
      }
    }
  });
  y = doc.lastAutoTable.finalY + 6;

  /* Summary */
  doc.autoTable({
    startY: y, theme: "grid",
    margin: { left: M, right: M, bottom: 18 },
    head: [app.view.summary.map(s => s.label)],
    body: [app.view.summary.map(s => String(s.value))],
    styles: { halign: "center", fontSize: 10, cellPadding: 2.5, lineColor: [220, 227, 237], lineWidth: 0.2 },
    headStyles: { fillColor: T.tint2, textColor: NAVY, fontSize: 8 },
    bodyStyles: { fontStyle: "bold", textColor: NAVY }
  });
  y = doc.lastAutoTable.finalY + 8;

  /* Comments + signatures */
  const need = isStudent ? 60 : 30;
  if (y + need > H - 16) { doc.addPage(); y = 20; }

  if (isStudent) {
    [["Class Teacher's Comment: ", app.view.teacher],
     ["Head Teacher's Comment: ",  app.view.head]].forEach(([label, text]) => {
      doc.setFont("helvetica", "bold").setFontSize(9).setTextColor(...NAVY).text(label, M, y);
      const lw = doc.getTextWidth(label);
      doc.setFont("helvetica", "normal").setTextColor(30, 41, 59);
      const lines = doc.splitTextToSize(text || "—", W - 2 * M - lw);
      doc.text(lines, M + lw, y);
      y += Math.max(lines.length * 4.5, 5) + 2;
      doc.setDrawColor(148, 163, 184).setLineDashPattern([0.6, 0.8], 0)
         .line(M, y, W - M, y).setLineDashPattern([], 0);
      y += 7;
    });
    y += 10;
  } else {
    y += 6;
  }

  doc.setDrawColor(55, 65, 81).setLineWidth(0.3);
  const sw = 60;
  [[W * 0.25, "Class Teacher's Signature"], [W * 0.75, "Head Teacher's Signature"]].forEach(([cx, t]) => {
    doc.line(cx - sw / 2, y, cx + sw / 2, y);
    doc.setFont("helvetica", "bold").setFontSize(9).setTextColor(30, 41, 59)
       .text(t, cx, y + 5, { align: "center" });
  });

  /* Footer on every page */
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(220, 227, 237).setLineWidth(0.2).line(M, H - 11, W - M, H - 11);
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(100, 116, 139);
    doc.text("Generated by BetterResults | BetterSchool", M, H - 6.5);
    doc.text(`Page ${i} of ${pages}`, W - M, H - 6.5, { align: "right" });
  }

  const who = isStudent ? studentName(app.selectedStudent) : "Class Master Sheet";
  const fileName = [isStudent ? "Broadsheet" : "MasterSheet", who, a.className, a.term, a.session]
    .join("_").replace(/[^a-z0-9_-]+/gi, "-").replace(/-+/g, "-") + ".pdf";
  doc.save(fileName);
}

function downloadFlow(type) {
  if (type === "student" && !app.selectedStudent) {
    showMessage("studentValidation", "Please select a student first.", "warning");
    return;
  }
  if (openPreview(type)) downloadPDF();
}

/* ---------- refresh ---------- */
function refreshApplication() {
  const id = app.selectedStudent ? studentId(app.selectedStudent) : "";
  loadWorkspace();
  populateStudentDropdown();
  const select = get("studentSelect");
  if (select && id) select.value = id;
  selectStudent();
  if (!get("documentPreview").hidden) { renderCurrent(); }
}

/* =====================================================
   DOCUMENT COLOURS — scoped to .print-area ONLY
   ===================================================== */
const THEME_KEY = "betterResultsTheme";
const THEME_DEFAULT = { primary: "#142B55", accent: "#2563EB" };
const THEME_PRESETS = [
  { name: "Navy Blue",       primary: "#142B55", accent: "#2563EB" },
  { name: "Emerald",         primary: