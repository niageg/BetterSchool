document.addEventListener("DOMContentLoaded", function () {

    // =====================================
    // CONFIGURATION AND STORAGE
    // =====================================

    const ACADEMIC_KEY = "betterResultsAcademicSetup";

    const LEGACY_STUDENT_KEY = "betterResultsStudents";
    const COUNT_KEY = "betterResultsStudentCount";

    const academicData = JSON.parse(
        localStorage.getItem(ACADEMIC_KEY) || "{}"
    );

    // Create a unique key for the selected academic workspace.
    // If no academic setup exists yet, use a temporary workspace.

    const workspaceKey = [
        academicData.session || "default-session",
        academicData.term || "default-term",
        academicData.className || "default-class"
    ].join("_").toLowerCase().replace(/[^a-z0-9_-]/g, "-");

    const STUDENT_KEY = `betterResultsStudents_${workspaceKey}`;


    // =====================================
    // ELEMENTS
    // =====================================

    const studentList = document.getElementById("studentList");

    const totalStudents = document.getElementById("totalStudents");

    const searchInput = document.getElementById("studentSearch");

    const clearSearch = document.getElementById("clearSearch");

    const studentModal = document.getElementById("studentModal");

    const importModal = document.getElementById("importModal");

    const studentForm = document.getElementById("studentForm");

    const importForm = document.getElementById("importForm");

    const studentNameInput = document.getElementById("studentName");

    const admissionInput = document.getElementById("admissionNumber");

    const bulkInput = document.getElementById("bulkStudentInput");

    const csvInput = document.getElementById("studentCSV");

    const studentFormMessage = document.getElementById("studentFormMessage");

    const importMessage = document.getElementById("importMessage");

    const studentModalTitle = document.getElementById("studentModalTitle");

    const saveStudentBtn = document.getElementById("saveStudentBtn");

    const emptyState = document.getElementById("emptyState");

    const noSearchResults = document.getElementById("noSearchResults");

    const listInformation = document.getElementById("listInformation");


    // =====================================
    // PROFILE
    // =====================================

    const teacherName =
        localStorage.getItem("betterResultsTeacherName") ||
        "Registered Teacher";

    document.getElementById("profileAvatar").textContent =
        teacherName.charAt(0).toUpperCase();


    // =====================================
    // LOAD STUDENTS
    // =====================================

    let students = JSON.parse(
        localStorage.getItem(STUDENT_KEY) || "[]"
    );

    // Migrate old general student records only when there is
    // no data already saved for the current workspace.

    if (
        !localStorage.getItem(STUDENT_KEY) &&
        academicData.session &&
        academicData.className
    ) {

        const legacyStudents = JSON.parse(
            localStorage.getItem(LEGACY_STUDENT_KEY) || "[]"
        );

        if (Array.isArray(legacyStudents)) {
            students = legacyStudents;
        }

    }

    // Ensure every student has a unique ID and valid fields.

    students = students
        .filter(student =>
            student &&
            typeof student.name === "string" &&
            student.name.trim()
        )
        .map(student => ({
            id: String(student.id || createId()),
            name: student.name.trim(),
            admissionNumber:
                String(student.admissionNumber || "").trim()
        }));


    // =====================================
    // SAVE DATA
    // =====================================

    function saveStudents() {

        try {

            localStorage.setItem(
                STUDENT_KEY,
                JSON.stringify(students)
            );

            // Compatibility with the Academic Setup summary.
            // This is a current-workspace count, not a school-wide count.

            localStorage.setItem(
                COUNT_KEY,
                String(students.length)
            );

            updateStudentCount();

        } catch (error) {

            alert(
                "Unable to save student records. Your browser storage may be full."
            );

        }

    }


    // =====================================
    // UNIQUE ID
    // =====================================

    function createId() {

        if (window.crypto && crypto.randomUUID) {
            return crypto.randomUUID();
        }

        return Date.now() + "-" + Math.random().toString(36).slice(2);

    }


    // =====================================
    // NORMALISE TEXT
    // =====================================

    function normalise(value) {

        return String(value || "")
            .trim()
            .replace(/\s+/g, " ")
            .toLowerCase();

    }


    // =====================================
    // DUPLICATE PROTECTION
    // =====================================

    function findDuplicate(name, admissionNumber, excludedId = null) {

        const cleanName = normalise(name);

        const cleanAdmission = normalise(admissionNumber);

        return students.find(student => {

            if (student.id === excludedId) {
                return false;
            }

            const sameName =
                normalise(student.name) === cleanName;

            const sameAdmission =
                cleanAdmission &&
                normalise(student.admissionNumber) === cleanAdmission;

            return sameName || sameAdmission;

        });

    }


    // =====================================
    // MESSAGE HELPER
    // =====================================

    function showMessage(element, message, type) {

        element.textContent = message;

        element.className =
            type === "success"
                ? "modal-message success-message"
                : "modal-message error-message";

    }


    // =====================================
    // OPEN AND CLOSE MODALS
    // =====================================

    function openModal(modal) {

        modal.hidden = false;

        document.body.style.overflow = "hidden";

    }

    function closeModal(modal) {

        modal.hidden = true;

        document.body.style.overflow = "";

    }


    document.querySelectorAll("[data-close]").forEach(button => {

        button.addEventListener("click", function () {

            const modal = document.getElementById(
                button.dataset.close
            );

            if (modal) {
                closeModal(modal);
            }

        });

    });


    // Close when clicking outside the modal.

    [studentModal, importModal].forEach(modal => {

        modal.addEventListener("click", function (event) {

            if (event.target === modal) {
                closeModal(modal);
            }

        });

    });


    // Close using Escape.

    document.addEventListener("keydown", function (event) {

        if (event.key === "Escape") {

            if (!studentModal.hidden) {
                closeModal(studentModal);
            }

            if (!importModal.hidden) {
                closeModal(importModal);
            }

        }

    });


    // =====================================
    // ADD STUDENT BUTTON
    // =====================================

    function openAddStudentForm() {

        studentForm.reset();

        studentForm.dataset.editingId = "";

        studentModalTitle.textContent = "Add Student";

        saveStudentBtn.textContent = "Save Student";

        studentFormMessage.textContent = "";

        openModal(studentModal);

        setTimeout(() => studentNameInput.focus(), 100);

    }

    document.getElementById("addStudentBtn")
        .addEventListener("click", openAddStudentForm);

    document.getElementById("emptyAddStudentBtn")
        .addEventListener("click", openAddStudentForm);


    // =====================================
    // SAVE OR UPDATE STUDENT
    // =====================================

    studentForm.addEventListener("submit", function (event) {

        event.preventDefault();

        const name = studentNameInput.value
            .trim()
            .replace(/\s+/g, " ");

        const admissionNumber = admissionInput.value.trim();

        const editingId = studentForm.dataset.editingId || null;


        if (!name) {

            showMessage(
                studentFormMessage,
                "Please enter the student's full name.",
                "error"
            );

            return;

        }


        // Check for duplicate names or admission numbers.

        const duplicate = findDuplicate(
            name,
            admissionNumber,
            editingId
        );

        if (duplicate) {

            const reason =
                normalise(duplicate.name) === normalise(name)
                    ? "A student with this name already exists."
                    : "This admission number is already in use.";

            showMessage(
                studentFormMessage,
                reason + " Please check the student list.",
                "error"
            );

            return;

        }


        // UPDATE EXISTING STUDENT

        if (editingId) {

            const student = students.find(
                item => item.id === editingId
            );

            if (!student) return;

            student.name = name;

            student.admissionNumber = admissionNumber;

            showMessage(
                studentFormMessage,
                "Student information updated successfully.",
                "success"
            );

        }


        // ADD NEW STUDENT

        else {

            students.push({
                id: createId(),
                name: name,
                admissionNumber: admissionNumber
            });

            showMessage(
                studentFormMessage,
                "Student added successfully.",
                "success"
            );

        }


        saveStudents();

        renderStudents();

        setTimeout(() => closeModal(studentModal), 600);

    });


    // =====================================
    // EDIT STUDENT
    // =====================================

    function editStudent(id) {

        const student = students.find(
            item => item.id === id
        );

        if (!student) return;

        studentForm.reset();

        studentForm.dataset.editingId = student.id;

        studentNameInput.value = student.name;

        admissionInput.value = student.admissionNumber;

        studentModalTitle.textContent = "Edit Student";

        saveStudentBtn.textContent = "Save Changes";

        studentFormMessage.textContent = "";

        openModal(studentModal);

        setTimeout(() => studentNameInput.focus(), 100);

    }


    // =====================================
    // DELETE STUDENT
    // =====================================

    function deleteStudent(id) {

        const student = students.find(
            item => item.id === id
        );

        if (!student) return;

        const confirmed = confirm(
            `Are you sure you want to remove ${student.name} from your student list?`
        );

        if (!confirmed) return;

        students = students.filter(
            item => item.id !== id
        );

        saveStudents();

        renderStudents();

    }


    // =====================================
    // DISPLAY STUDENTS
    // =====================================

    function renderStudents() {

        const searchTerm = normalise(searchInput.value);

        const filteredStudents = students.filter(student => {

            const nameMatch =
                normalise(student.name).includes(searchTerm);

            const admissionMatch =
                normalise(student.admissionNumber).includes(searchTerm);

            return nameMatch || admissionMatch;

        });


        studentList.innerHTML = "";


        // No students at all.

        if (students.length === 0) {

            emptyState.hidden = false;

            noSearchResults.hidden = true;

            studentList.hidden = true;

            listInformation.textContent = "Showing 0 students";

            return;

        }


        emptyState.hidden = true;

        studentList.hidden = false;


        // No search results.

        if (filteredStudents.length === 0) {

            noSearchResults.hidden = false;

        } else {

            noSearchResults.hidden = true;

        }


        // Create each student row.

        filteredStudents.forEach((student, index) => {

            const row = document.createElement("div");

            row.className = "student-row";


            // Student name and avatar.

            const nameContainer = document.createElement("div");

            nameContainer.className = "student-name";

            const avatar = document.createElement("div");

            avatar.className = "student-avatar";

            avatar.textContent = student.name
                .split(/\s+/)
                .slice(0, 2)
                .map(word => word.charAt(0))
                .join("")
                .toUpperCase();

            const nameDetails = document.createElement("div");

            const name = document.createElement("strong");

            name.textContent = student.name;

            const number = document.createElement("small");

            number.textContent = `Student ${index + 1}`;

            nameDetails.appendChild(name);

            nameDetails.appendChild(number);

            nameContainer.appendChild(avatar);

            nameContainer.appendChild(nameDetails);


            // Admission number.

            const admission = document.createElement("div");

            admission.className = "admission-number";

            if (student.admissionNumber) {

                admission.textContent = student.admissionNumber;

            } else {

                admission.textContent = "Not provided";

                admission.classList.add("no-admission");

            }


            // Actions.

            const actions = document.createElement("div");

            actions.className = "row-actions";

            const editButton = document.createElement("button");

            editButton.type = "button";

            editButton.className = "action-button edit-action";

            editButton.textContent = "Edit";

            editButton.dataset.action = "edit";

            editButton.dataset.id = student.id;


            const deleteButton = document.createElement("button");

            deleteButton.type = "button";

            deleteButton.className = "action-button delete-action";

            deleteButton.textContent = "Delete";

            deleteButton.dataset.action = "delete";

            deleteButton.dataset.id = student.id;


            actions.appendChild(editButton);

            actions.appendChild(deleteButton);


            row.appendChild(nameContainer);

            row.appendChild(admission);

            row.appendChild(actions);

            studentList.appendChild(row);

        });


        listInformation.textContent =
            `Showing ${filteredStudents.length} of ${students.length} students`;

    }


    // =====================================
    // STUDENT ACTIONS
    // =====================================

    studentList.addEventListener("click", function (event) {

        const button = event.target.closest("button");

        if (!button) return;

        const id = button.dataset.id;

        if (button.dataset.action === "edit") {

            editStudent(id);

        }

        if (button.dataset.action === "delete") {

            deleteStudent(id);

        }

    });


    // =====================================
    // SEARCH
    // =====================================

    searchInput.addEventListener("input", function () {

        clearSearch.hidden = !searchInput.value;

        renderStudents();

    });


    clearSearch.addEventListener("click", function () {

        searchInput.value = "";

        clearSearch.hidden = true;

        renderStudents();

        searchInput.focus();

    });


    // =====================================
    // OPEN IMPORT MODAL
    // =====================================

    document.getElementById("importStudentsBtn")
        .addEventListener("click", function () {

            importForm.reset();

            importMessage.textContent = "";

            openModal(importModal);

        });


    // =====================================
    // CSV PARSER
    // Supports quoted values and commas inside quotes.
    // =====================================

    function parseCSVLine(line) {

        const result = [];

        let value = "";

        let insideQuotes = false;

        for (let i = 0; i < line.length; i++) {

            const character = line[i];

            if (character === '"') {

                if (insideQuotes && line[i + 1] === '"') {

                    value += '"';

                    i++;

                } else {

                    insideQuotes = !insideQuotes;

                }

            } else if (character === "," && !insideQuotes) {

                result.push(value.trim());

                value = "";

            } else {

                value += character;

            }

        }

        result.push(value.trim());

        return result;

    }


    // =====================================
    // READ CSV FILE
    // =====================================

    csvInput.addEventListener("change", async function () {

        const file = csvInput.files[0];

        if (!file) return;

        if (!file.name.toLowerCase().endsWith(".csv")) {

            showMessage(
                importMessage,
                "Please select a valid CSV file.",
                "error"
            );

            return;

        }

        try {

            const text = await file.text();

            bulkInput.value = text;

            showMessage(
                importMessage,
                "CSV file loaded. Review the information before importing.",
                "success"
            );

        } catch (error) {

            showMessage(
                importMessage,
                "Unable to read this file.",
                "error"
            );

        }

    });


    // =====================================
    // IMPORT MULTIPLE STUDENTS
    // =====================================

    importForm.addEventListener("submit", function (event) {

        event.preventDefault();

        const input = bulkInput.value.trim();

        if (!input) {

            showMessage(
                importMessage,
                "Enter student information or upload a CSV file.",
                "error"
            );

            return;

        }


        const lines = input
            .split(/\r?\n/)
            .map(line => line.trim())
            .filter(Boolean);


        let added = 0;

        let skipped = 0;

        const imported = [];


        lines.forEach((line, index) => {

            const columns = parseCSVLine(line);

            const name = (columns[0] || "")
                .trim()
                .replace(/\s+/g, " ");

            const admissionNumber = (columns[1] || "").trim();


            // Skip empty rows.

            if (!name) {

                skipped++;

                return;

            }


            // Skip common CSV headings.

            if (
                index === 0 &&
                /^(student\s*name|name)$/i.test(name)
            ) {

                return;

            }


            // Prevent duplicates within the existing list.

            const duplicate = findDuplicate(
                name,
                admissionNumber
            );


            // Also prevent duplicates within this import.

            const duplicateInImport = imported.some(student => {

                return (
                    normalise(student.name) === normalise(name) ||
                    (
                        admissionNumber &&
                        normalise(student.admissionNumber) ===
                        normalise(admissionNumber)
                    )
                );

            });


            if (duplicate || duplicateInImport) {

                skipped++;

                return;

            }


            imported.push({
                id: createId(),
                name: name,
                admissionNumber: admissionNumber
            });

        });


        if (imported.length === 0) {

            showMessage(
                importMessage,
                "No new students were added. Check the information and duplicates.",
                "error"
            );

            return;

        }


        students = [...students, ...imported];

        added = imported.length;

        saveStudents();

        renderStudents();

        showMessage(
            importMessage,
            `${added} student(s) imported successfully. ${skipped} row(s) skipped.`,
            "success"
        );


        setTimeout(() => {

            closeModal(importModal);

            importForm.reset();

        }, 1200);

    });


    // =====================================
    // UPDATE STUDENT COUNT
    // =====================================

    function updateStudentCount() {

        totalStudents.textContent = students.length;

    }


    // =====================================
    // INITIALISE MODULE
    // =====================================

    saveStudents();

    renderStudents();

    updateStudentCount();

});
