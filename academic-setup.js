document.addEventListener("DOMContentLoaded", function () {

    // STORAGE KEYS
    const ACADEMIC_KEY = "betterResultsAcademicSetup";
    const SUBJECT_KEY = "betterResultsSubjects";

    // ELEMENTS
    const academicForm = document.getElementById("academicForm");
    const subjectForm = document.getElementById("subjectForm");

    const sessionInput = document.getElementById("academicSession");
    const termInput = document.getElementById("academicTerm");
    const classInput = document.getElementById("academicClass");
    const teacherInput = document.getElementById("classMaster");

    const subjectInput = document.getElementById("subjectName");
    const subjectList = document.getElementById("subjectList");
    const subjectSearch = document.getElementById("subjectSearch");

    const subjectSubmitBtn = document.getElementById("subjectSubmitBtn");
    const cancelEditBtn = document.getElementById("cancelEditBtn");
    const editAcademicBtn = document.getElementById("editAcademicBtn");

    const academicMessage = document.getElementById("academicMessage");
    const subjectMessage = document.getElementById("subjectMessage");

    const emptySubjects = document.getElementById("emptySubjects");

    // CLASS MASTER FROM REGISTERED PROFILE
    // Replace this key with the actual authentication/profile key
    // used by your BetterResults application.

    function getRegisteredTeacherName() {

        const savedName = localStorage.getItem("betterResultsTeacherName");

        return savedName || "Registered Teacher";
    }

    teacherInput.value = getRegisteredTeacherName();

    document.getElementById("profileAvatar").textContent =
        getRegisteredTeacherName().charAt(0).toUpperCase();


    // LOAD SAVED DATA

    let academicData =
        JSON.parse(localStorage.getItem(ACADEMIC_KEY)) || {};

    let subjects =
        JSON.parse(localStorage.getItem(SUBJECT_KEY)) || [];

    let editingSubjectId = null;


    // SAVE FUNCTIONS

    function saveAcademicData() {
        localStorage.setItem(
            ACADEMIC_KEY,
            JSON.stringify(academicData)
        );
    }

    function saveSubjects() {
        localStorage.setItem(
            SUBJECT_KEY,
            JSON.stringify(subjects)
        );
    }


    // DISPLAY MESSAGE

    function showMessage(element, message, type) {

        element.textContent = message;

        element.className =
            type === "success"
                ? "form-message success-message"
                : "form-message error-message";

    }


    // LOAD ACADEMIC INFORMATION INTO FORM

    function loadAcademicForm() {

        sessionInput.value = academicData.session || "";
        termInput.value = academicData.term || "";
        classInput.value = academicData.className || "";

        teacherInput.value = getRegisteredTeacherName();
    }


    // SAVE ACADEMIC INFORMATION

    academicForm.addEventListener("submit", function (event) {

        event.preventDefault();

        const session = sessionInput.value.trim();
        const term = termInput.value;
        const className = classInput.value;

        if (!session || !term || !className) {

            showMessage(
                academicMessage,
                "Please complete all required academic information.",
                "error"
            );

            return;
        }

        // Validate academic session format: 2025/2026

        if (!/^\d{4}\/\d{4}$/.test(session)) {

            showMessage(
                academicMessage,
                "Enter the session in this format: 2025/2026.",
                "error"
            );

            return;
        }

        const years = session.split("/").map(Number);

        if (years[1] !== years[0] + 1) {

            showMessage(
                academicMessage,
                "The second year should be one year after the first year.",
                "error"
            );

            return;
        }

        academicData = {
            session: session,
            term: term,
            className: className,
            classMaster: getRegisteredTeacherName()
        };

        saveAcademicData();

        updateSummary();

        showMessage(
            academicMessage,
            "Academic information saved successfully!",
            "success"
        );

    });


    // EDIT ACADEMIC INFORMATION

    editAcademicBtn.addEventListener("click", function () {

        loadAcademicForm();

        sessionInput.focus();

        academicMessage.textContent = "";

        academicForm.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

    });


    // UPDATE WORKSPACE SUMMARY

    function updateSummary() {

        document.getElementById("summarySession").textContent =
            academicData.session || "Not set";

        document.getElementById("summaryTerm").textContent =
            academicData.term || "Not set";

        document.getElementById("summaryClass").textContent =
            academicData.className || "Not set";

        document.getElementById("summaryTeacher").textContent =
            getRegisteredTeacherName();

        document.getElementById("summarySubjects").textContent =
            subjects.length;

        // Integrate this with the actual student-management module.
        // For now, it reads the optional shared student count key.

        const studentCount =
            Number(localStorage.getItem("betterResultsStudentCount")) || 0;

        document.getElementById("summaryStudents").textContent =
            studentCount;

        document.getElementById("subjectCount").textContent =
            subjects.length;

        const status = document.getElementById("setupStatus");

        if (
            academicData.session &&
            academicData.term &&
            academicData.className
        ) {

            status.textContent = "Workspace Configured";
            status.classList.add("configured");

        } else {

            status.textContent = "Not Configured";
            status.classList.remove("configured");

        }

    }


    // ADD SUBJECT

    subjectForm.addEventListener("submit", function (event) {

        event.preventDefault();

        const subjectName = subjectInput.value.trim();

        if (!subjectName) {

            showMessage(
                subjectMessage,
                "Please enter a subject name.",
                "error"
            );

            return;
        }

        // PREVENT DUPLICATE SUBJECTS

        const duplicate = subjects.some(function (subject) {

            return (
                subject.name.toLowerCase() === subjectName.toLowerCase() &&
                subject.id !== editingSubjectId
            );

        });

        if (duplicate) {

            showMessage(
                subjectMessage,
                "This subject already exists.",
                "error"
            );

            return;
        }


        // EDIT EXISTING SUBJECT

        if (editingSubjectId !== null) {

            const subject = subjects.find(
                item => item.id === editingSubjectId
            );

            if (subject) {
                subject.name = subjectName;
            }

            editingSubjectId = null;

            subjectSubmitBtn.textContent = "+ Add Subject";
            cancelEditBtn.hidden = true;

            showMessage(
                subjectMessage,
                "Subject updated successfully!",
                "success"
            );

        }

        // ADD NEW SUBJECT

        else {

            const newSubject = {
                id: Date.now() + Math.random(),
                name: subjectName
            };

            subjects.push(newSubject);

            showMessage(
                subjectMessage,
                "Subject added successfully!",
                "success"
            );

        }

        saveSubjects();

        subjectInput.value = "";

        renderSubjects();

        updateSummary();

    });


    // DISPLAY SUBJECTS

    function renderSubjects() {

        const searchValue =
            subjectSearch.value.trim().toLowerCase();

        const filteredSubjects = subjects.filter(function (subject) {

            return subject.name.toLowerCase().includes(searchValue);

        });

        subjectList.innerHTML = "";

        if (filteredSubjects.length === 0) {

            emptySubjects.style.display = "block";

            emptySubjects.querySelector("h3").textContent =
                subjects.length === 0
                    ? "No subjects added yet"
                    : "No matching subjects found";

            emptySubjects.querySelector("p").textContent =
                subjects.length === 0
                    ? "Start by adding the subjects taught in this class."
                    : "Try another search term.";

            return;
        }

        emptySubjects.style.display = "none";


        filteredSubjects.forEach(function (subject, index) {

            const row = document.createElement("tr");

            const numberCell = document.createElement("td");
            numberCell.textContent = index + 1;

            const nameCell = document.createElement("td");
            nameCell.textContent = subject.name;

            const actionCell = document.createElement("td");

            const actionContainer = document.createElement("div");
            actionContainer.className = "subject-actions";

            const editButton = document.createElement("button");

            editButton.type = "button";
            editButton.className = "action-btn edit-btn";
            editButton.textContent = "Edit";
            editButton.dataset.action = "edit";
            editButton.dataset.id = subject.id;

            const deleteButton = document.createElement("button");

            deleteButton.type = "button";
            deleteButton.className = "action-btn delete-btn";
            deleteButton.textContent = "Remove";
            deleteButton.dataset.action = "delete";
            deleteButton.dataset.id = subject.id;

            actionContainer.appendChild(editButton);
            actionContainer.appendChild(deleteButton);

            actionCell.appendChild(actionContainer);

            row.appendChild(numberCell);
            row.appendChild(nameCell);
            row.appendChild(actionCell);

            subjectList.appendChild(row);

        });

    }


    // SEARCH SUBJECTS

    subjectSearch.addEventListener("input", function () {

        renderSubjects();

    });


    // EDIT OR REMOVE SUBJECT

    subjectList.addEventListener("click", function (event) {

        const button = event.target.closest("button");

        if (!button) return;

        const subjectId = Number(button.dataset.id);
        const action = button.dataset.action;

        const subject = subjects.find(
            item => item.id === subjectId
        );

        if (!subject) return;


        // EDIT

        if (action === "edit") {

            editingSubjectId = subjectId;

            subjectInput.value = subject.name;

            subjectSubmitBtn.textContent = "Save Changes";

            cancelEditBtn.hidden = false;

            subjectInput.focus();

            subjectMessage.textContent = "";

            subjectForm.scrollIntoView({
                behavior: "smooth",
                block: "center"
            });

        }


        // REMOVE

        if (action === "delete") {

            const confirmed = confirm(
                `Are you sure you want to remove "${subject.name}"?`
            );

            if (!confirmed) return;

            subjects = subjects.filter(
                item => item.id !== subjectId
            );

            if (editingSubjectId === subjectId) {
                resetSubjectForm();
            }

            saveSubjects();

            renderSubjects();

            updateSummary();

            showMessage(
                subjectMessage,
                "Subject removed successfully.",
                "success"
            );

        }

    });


    // CANCEL SUBJECT EDITING

    function resetSubjectForm() {

        editingSubjectId = null;

        subjectInput.value = "";

        subjectSubmitBtn.textContent = "+ Add Subject";

        cancelEditBtn.hidden = true;

    }

    cancelEditBtn.addEventListener("click", function () {

        resetSubjectForm();

        subjectMessage.textContent = "";

    });


    // INITIALISE MODULE

    loadAcademicForm();

    renderSubjects();

    updateSummary();

});