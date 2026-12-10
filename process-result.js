document.addEventListener("DOMContentLoaded", function () {

    "use strict";


    // =========================================
    // 1. STORAGE HELPERS
    // =========================================

    function readJSON(key, fallback) {

        try {

            const value = localStorage.getItem(key);

            return value ? JSON.parse(value) : fallback;

        } catch (error) {

            console.error("Storage error:", error);

            return fallback;

        }

    }


    function writeJSON(key, value) {

        localStorage.setItem(
            key,
            JSON.stringify(value)
        );

    }


    function createId() {

        return window.crypto?.randomUUID

            ? window.crypto.randomUUID()

            : Date.now() + Math.random().toString(16).slice(2);

    }



    // =========================================
    // 2. ACADEMIC WORKSPACE
    // =========================================

    const academic = readJSON(
        "betterResultsAcademicSetup",
        {}
    );


    const school = readJSON(
        "betterResultsSchoolSetup",
        {}
    );


    const workspace = [

        academic.session || "default-session",

        academic.term || "default-term",

        academic.className || "default-class"

    ].join("_").toLowerCase().replace(/[^a-z0-9_-]/g, "-");


    const marksKey =
        `betterResultsMarks_${workspace}`;


    const studentKey =
        `betterResultsStudents_${workspace}`;


    const processedKey =
        `betterResultsProcessed_${workspace}`;


    const lockKey =
        `betterResultsLock_${workspace}`;


    const auditKey =
        `betterResultsAudit_${workspace}`;



    // =========================================
    // 3. LOAD STUDENTS, SUBJECTS AND MARKS
    // =========================================

    const rawStudents = readJSON(studentKey, []);

    const rawSubjects = readJSON(
        "betterResultsSubjects",
        []
    );


    let marks = readJSON(marksKey, []);


    let audit = readJSON(auditKey, []);


    let processed = readJSON(processedKey, null);


    let lock = readJSON(lockKey, null);



    const students = rawStudents.map((student, index) => ({

        ...student,

        id: String(
            student.id ??
            student.admissionNumber ??
            index
        ),

        name:
            student.name ||
            student.fullName ||
            "",

        admissionNumber:
            student.admissionNumber ||
            student.admissionNo ||
            ""

    }));



    const subjects = rawSubjects.map((subject, index) => {

        if (typeof subject === "string") {

            return {

                id: subject.toLowerCase().replace(/\s+/g, "-"),

                name: subject

            };

        }


        return {

            ...subject,

            id: String(
                subject.id ??
                subject.name ??
                index
            ),

            name:
                subject.name ||
                subject.subjectName ||
                ""

        };

    });



    // =========================================
    // 4. ASSESSMENT STRUCTURE
    // =========================================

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

                id: String(
                    item.id ||
                    `component-${index}`
                ),

                name:
                    item.name ||
                    item.label ||
                    `Assessment ${index + 1}`,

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


        const ca1 = Number(
            config.ca1 ?? config.firstCA ?? 30
        );


        const ca2 = Number(
            config.ca2 ?? config.secondCA ?? 20
        );


        const exam = Number(
            config.exam ?? config.examination ?? 70
        );


        if (
            option.includes("two") ||
            option.includes("2") ||
            config.twoCA
        ) {

            return [

                {
                    id: "ca1",
                    name: "First CA",
                    maximum: ca1
                },

                {
                    id: "ca2",
                    name: "Second CA",
                    maximum: ca2
                },

                {
                    id: "exam",
                    name: "Examination",
                    maximum: exam
                }

            ];

        }


        return [

            {
                id: "ca",
                name: "CA",
                maximum: ca1
            },

            {
                id: "exam",
                name: "Examination",
                maximum: exam
            }

        ];

    }



    const components = getComponents();


    if (

        !components.length ||

        components.some(component =>
            !Number.isFinite(component.maximum) ||
            component.maximum <= 0
        )

    ) {

        alert(
            "Invalid assessment configuration. Please check your school assessment settings."
        );

        return;

    }


    const maximumTotal = components.reduce(

        (sum, component) =>
            sum + component.maximum,

        0

    );


    const allowDecimal =

        config.allowDecimal === true ||

        config.decimalMarks === true;



    // =========================================
    // 5. GRADING CONFIGURATION
    // =========================================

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


    const grades = Array.isArray(savedGrades) && savedGrades.length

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



    // =========================================
    // 6. POSITIONING
    // STANDARD COMPETITION RANKING
    // =========================================

    function assignPositions(items, scoreField) {

        const sorted = [...items].sort((a, b) => {

            return b[scoreField] - a[scoreField];

        });


        let previousScore = null;

        let currentPosition = 0;


        sorted.forEach((item, index) => {

            const score = item[scoreField];


            if (score !== previousScore) {

                currentPosition = index + 1;

                previousScore = score;

            }


            item.position = currentPosition;

        });


        return sorted;

    }



    function ordinal(position) {

        const remainder100 = position % 100;


        if (remainder100 >= 11 && remainder100 <= 13) {

            return position + "th";

        }


        switch (position % 10) {

            case 1:
                return position + "st";

            case 2:
                return position + "nd";

            case 3:
                return position + "rd";

            default:
                return position + "th";

        }

    }



    // =========================================
    // 7. ACADEMIC INFORMATION
    // =========================================

    document.getElementById("session").textContent =
        academic.session || "Not set";


    document.getElementById("term").textContent =
        academic.term || "Not set";


    document.getElementById("className").textContent =
        academic.className || "Not set";



    // =========================================
    // 8. FIND SAVED MARK RECORD
    // =========================================

    function getMark(studentId, subjectId) {

        return marks.find(record =>

            String(record.studentId) === String(studentId) &&

            String(record.subjectId) === String(subjectId)

        );

    }



    // =========================================
    // 9. VALIDATE ASSESSMENT SCORES
    // =========================================

    function validateScores(scores) {

        const missing = [];

        let total = 0;

        let invalid = false;


        components.forEach(component => {

            const value = scores?.[component.id];


            if (

                value === "" ||

                value === undefined ||

                value === null

            ) {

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


        const complete =

            missing.length === 0 &&

            !invalid;


        const percentage = complete

            ? total / maximumTotal * 100

            : null;


        const grade = complete

            ? getGrade(percentage)

            : null;


        return {

            total,

            missing,

            invalid,

            complete,

            percentage,

            grade

        };

    }



    // =========================================
    // 10. CHECK COMPLETION
    // =========================================

    function checkCompletion() {

        let completeStudents = 0;

        let completedSubjects = 0;

        let missingCount = 0;


        const missingRecords = [];


        const studentStatus = new Map();


        const subjectStatus = new Map();



        students.forEach(student => {

            let studentComplete = true;


            subjects.forEach(subject => {

                const record = getMark(
                    student.id,
                    subject.id
                );


                if (!record) {

                    studentComplete = false;

                    missingCount += components.length;


                    missingRecords.push({

                        student,

                        subject,

                        missing: components.map(c => c.name),

                        status: "No marks entered"

                    });

                    return;

                }


                const result = validateScores(record.scores);


                if (!result.complete) {

                    studentComplete = false;


                    missingCount +=

                        result.missing.length +

                        (result.invalid ? 1 : 0);


                    missingRecords.push({

                        student,

                        subject,

                        missing: result.missing,

                        status: result.invalid
                            ? "Invalid score"
                            : "Incomplete marks"

                    });

                }

            });


            studentStatus.set(student.id, studentComplete);


            if (studentComplete) {

                completeStudents++;

            }

        });



        subjects.forEach(subject => {

            let subjectComplete = true;


            students.forEach(student => {

                const record = getMark(
                    student.id,
                    subject.id
                );


                if (!record) {

                    subjectComplete = false;

                    return;

                }


                const result = validateScores(record.scores);


                if (!result.complete) {

                    subjectComplete = false;

                }

            });


            subjectStatus.set(subject.id, subjectComplete);


            if (subjectComplete) {

                completedSubjects++;

            }

        });



        return {

            completeStudents,

            completedSubjects,

            missingCount,

            missingRecords,

            studentStatus,

            subjectStatus,

            allComplete:

                students.length > 0 &&

                subjects.length > 0 &&

                completeStudents === students.length &&

                completedSubjects === subjects.length &&

                missingCount === 0

        };

    }



    // =========================================
    // 11. RENDER COMPLETION
    // =========================================

    function renderCompletion() {

        const result = checkCompletion();


        document.getElementById("studentCompletion").textContent =

            `${result.completeStudents}/${students.length}`;


        document.getElementById("subjectCompletion").textContent =

            `${result.completedSubjects}/${subjects.length}`;


        document.getElementById("missingCount").textContent =

            result.missingCount;


        document.getElementById("studentProgress").style.width =

            students.length

                ? `${result.completeStudents / students.length * 100}%`

                : "0%";


        document.getElementById("subjectProgress").style.width =

            subjects.length

                ? `${result.completedSubjects / subjects.length * 100}%`

                : "0%";



        const badge =
            document.getElementById("statusBadge");


        const message =
            document.getElementById("completionMessage");


        if (result.allComplete) {

            badge.textContent = "Ready to Process";

            badge.className = "badge badge-success";


            message.textContent =
                "All expected students and subjects have complete marks. You can process the results.";


            message.className = "notice notice-success";

        } else {

            badge.textContent = "Incomplete";

            badge.className = "badge badge-warning";


            message.textContent =

                `Processing is blocked. ${result.missingCount} missing or invalid assessment score(s) must be corrected, or an authorised exception must be recorded.`;


            message.className = "notice notice-warning";

        }



        // MISSING MARKS TABLE

        const missingSection =
            document.getElementById("missingSection");


        const missingTable =
            document.getElementById("missingTable");


        missingTable.innerHTML = "";


        missingSection.hidden =
            result.missingRecords.length === 0;


        result.missingRecords.forEach(item => {

            const tr = document.createElement("tr");


            const student = document.createElement("td");

            student.textContent =
                item.student.name;


            const subject = document.createElement("td");

            subject.textContent =
                item.subject.name;


            const missing = document.createElement("td");

            missing.textContent =

                item.missing.length

                    ? item.missing.join(", ")

                    : "Check entered scores";


            const status = document.createElement("td");

            status.textContent = item.status;


            tr.append(

                student,

                subject,

                missing,

                status

            );


            missingTable.appendChild(tr);

        });


        return result;

    }



    // =========================================
    // 12. AUDIT LOG
    // =========================================

    function recordAudit(action, details, actor) {

        audit.push({

            id: createId(),

            action,

            details,

            actor: actor || "System",

            timestamp: new Date().toISOString()

        });


        writeJSON(auditKey, audit);


        renderAudit();

    }



    function renderAudit() {

        const container =
            document.getElementById("auditLog");


        container.innerHTML = "";


        if (!audit.length) {

            container.textContent =
                "No audit records yet.";

            return;

        }


        [...audit].reverse().forEach(item => {

            const div =
                document.createElement("div");

            div.className = "audit-item";


            const title =
                document.createElement("strong");

            title.textContent =
                item.action;


            const details =
                document.createElement("p");

            details.textContent =
                `${item.details} | By: ${item.actor} | ${new Date(item.timestamp).toLocaleString()}`;


            div.append(title, details);


            container.appendChild(div);

        });

    }



    // =========================================
    // 13. AUTHORISED EXCEPTION
    // =========================================

    let exception = null;


    document.getElementById("exceptionButton").onclick = () => {

        if (lock?.locked) {

            alert("These results are already locked.");

            return;

        }


        document.getElementById("exceptionForm").hidden = false;

    };


    document.getElementById("cancelException").onclick = () => {

        document.getElementById("exceptionForm").hidden = true;

    };


    document.getElementById("confirmException").onclick = () => {

        const reason =

            document.getElementById("exceptionReason").value.trim();


        const authorisedBy =

            document.getElementById("authorisedBy").value.trim();


        if (!reason || !authorisedBy) {

            alert("Please enter the reason and authorised person's name.");

            return;

        }


        const confirmed = confirm(

            "Confirm that this exception has been approved by an authorised school official?"

        );


        if (!confirmed) return;


        exception = {

            id: createId(),

            reason,

            authorisedBy,

            approvedAt: new Date().toISOString(),

            missingCount: checkCompletion().missingCount

        };


        recordAudit(

            "AUTHORISED EXCEPTION",

            `Exception recorded. Reason: ${reason}. Missing scores at approval: ${exception.missingCount}.`,

            authorisedBy

        );


        document.getElementById("exceptionForm").hidden = true;


        alert(
            "Exception recorded for this processing session."
        );

    };



    // =========================================
    // 14. AUTOMATIC RESULT CALCULATION
    // =========================================

    function calculateResults() {

        const studentResults = [];


        const subjectResults = [];



        // SUBJECT RESULTS

        subjects.forEach(subject => {

            const subjectStudents = [];


            students.forEach(student => {

                const record = getMark(

                    student.id,

                    subject.id

                );


                if (!record) return;


                const result = validateScores(record.scores);


                if (!result.complete) return;


                subjectStudents.push({

                    studentId: student.id,

                    studentName: student.name,

                    admissionNumber: student.admissionNumber,

                    total: result.total,

                    percentage: result.percentage,

                    grade: result.grade?.grade || "",

                    remark: result.grade?.remark || ""

                });

            });



            assignPositions(
                subjectStudents,
                "total"
            );


            subjectResults.push({

                subjectId: subject.id,

                subjectName: subject.name,

                maximum: maximumTotal,

                students: subjectStudents,

                completedStudents: subjectStudents.length,

                classAverage: subjectStudents.length

                    ? subjectStudents.reduce(
                        (sum, item) => sum + item.total,
                        0
                    ) / subjectStudents.length

                    : null,

                highestScore: subjectStudents.length

                    ? Math.max(...subjectStudents.map(item => item.total))

                    : null,

                lowestScore: subjectStudents.length

                    ? Math.min(...subjectStudents.map(item => item.total))

                    : null

            });

        });



        // STUDENT AGGREGATES

        students.forEach(student => {

            let aggregate = 0;

            let completedSubjectsCount = 0;

            const subjectDetails = [];


            subjects.forEach(subject => {

                const record = getMark(

                    student.id,

                    subject.id

                );


                if (!record) return;


                const result = validateScores(record.scores);


                if (!result.complete) return;


                aggregate += result.total;

                completedSubjectsCount++;


                subjectDetails.push({

                    subjectId: subject.id,

                    subjectName: subject.name,

                    total: result.total,

                    maximum: maximumTotal,

                    percentage: result.percentage,

                    grade: result.grade?.grade || "",

                    remark: result.grade?.remark || ""

                });

            });



            const average = completedSubjectsCount

                ? aggregate / completedSubjectsCount

                : null;


            studentResults.push({

                studentId: student.id,

                studentName: student.name,

                admissionNumber: student.admissionNumber,

                aggregate,

                average,

                completedSubjects: completedSubjectsCount,

                expectedSubjects: subjects.length,

                complete: completedSubjectsCount === subjects.length,

                subjects: subjectDetails

            });

        });



        // OVERALL POSITIONS

        const rankableStudents = studentResults.filter(student =>

            student.completedSubjects > 0

        );


        assignPositions(

            rankableStudents,

            "aggregate"

        );



        const classAverage = rankableStudents.length

            ? rankableStudents.reduce(

                (sum, student) => sum + student.average,

                0

            ) / rankableStudents.length

            : null;



        const aggregates = rankableStudents.map(student =>

            student.aggregate

        );


        const highestAggregate = aggregates.length

            ? Math.max(...aggregates)

            : null;


        const lowestAggregate = aggregates.length

            ? Math.min(...aggregates)

            : null;



        return {

            studentResults,

            subjectResults,

            classAverage,

            highestAggregate,

            lowestAggregate,

            totalStudents: students.length,

            totalSubjects: subjects.length,

            processedAt: new Date().toISOString(),

            exception: exception

        };

    }



    // =========================================
    // 15. RENDER REVIEW
    // =========================================

    function renderReview(result) {

        document.getElementById("reviewSection").hidden = false;


        document.getElementById("classAverage").textContent =

            result.classAverage === null

                ? "—"

                : result.classAverage.toFixed(2);


        document.getElementById("highestAggregate").textContent =

            result.highestAggregate ?? "—";


        document.getElementById("lowestAggregate").textContent =

            result.lowestAggregate ?? "—";


        document.getElementById("processedStudents").textContent =

            result.studentResults.filter(item => item.completedSubjects > 0).length;



        // STUDENT RESULTS TABLE

        const studentTable =
            document.getElementById("studentResultsTable");


        studentTable.innerHTML = "";


        const sortedStudents = [...result.studentResults].sort((a, b) => {

            if (a.position && b.position) {

                return a.position - b.position;

            }

            if (a.position) return -1;

            if (b.position) return 1;

            return a.studentName.localeCompare(b.studentName);

        });



        sortedStudents.forEach(student => {

            const tr = document.createElement("tr");


            const position = document.createElement("td");

            position.className = "position-cell";

            position.textContent = student.position

                ? ordinal(student.position)

                : "Not ranked";


            const admission = document.createElement("td");

            admission.textContent =
                student.admissionNumber || "—";


            const name = document.createElement("td");

            name.textContent = student.studentName;


            const aggregate = document.createElement("td");

            aggregate.textContent = student.aggregate;


            const average = document.createElement("td");

            average.textContent = student.average === null

                ? "—"

                : student.average.toFixed(2);


            const completed = document.createElement("td");

            completed.textContent =

                `${student.completedSubjects}/${student.expectedSubjects}`;


            tr.append(

                position,

                admission,

                name,

                aggregate,

                average,

                completed

            );


            studentTable.appendChild(tr);

        });



        // SUBJECT STATISTICS

        const subjectTable =
            document.getElementById("subjectResultsTable");


        subjectTable.innerHTML = "";


        result.subjectResults.forEach(subject => {

            const tr = document.createElement("tr");


            const name = document.createElement("td");

            name.textContent = subject.subjectName;


            const average = document.createElement("td");

            average.textContent = subject.classAverage === null

                ? "—"

                : subject.classAverage.toFixed(2);


            const highest = document.createElement("td");

            highest.textContent =
                subject.highestScore ?? "—";


            const lowest = document.createElement("td");

            lowest.textContent =
                subject.lowestScore ?? "—";


            const count = document.createElement("td");

            count.textContent =
                subject.completedStudents;


            tr.append(

                name,

                average,

                highest,

                lowest,

                count

            );


            subjectTable.appendChild(tr);

        });



        const incomplete =

            result.studentResults.some(student => !student.complete);


        const reviewBadge =
            document.getElementById("reviewBadge");


        if (incomplete) {

            reviewBadge.textContent =
                "Exception Processing";

            reviewBadge.className =
                "badge badge-warning";

        } else {

            reviewBadge.textContent =
                "Processed";

            reviewBadge.className =
                "badge badge-success";

        }

    }



    // =========================================
    // 16. PROCESS RESULTS BUTTON
    // =========================================

    document.getElementById("processButton").onclick = () => {

        if (lock?.locked) {

            alert("These results are already locked.");

            return;

        }


        const completion = renderCompletion();


        if (!completion.allComplete && !exception) {

            alert(

                "Processing blocked. Complete all required marks or record an authorised exception."

            );

            return;

        }


        if (!students.length || !subjects.length) {

            alert("Students or subjects are missing from this class.");

            return;

        }


        const confirmed = confirm(

            "Are you sure you want to process these results? The system will calculate totals, grades, averages and positions."

        );


        if (!confirmed) return;


        const result = calculateResults();


        processed = {

            ...result,

            id: createId(),

            status: "processed",

            finalised: false,

            locked: false

        };


        writeJSON(processedKey, processed);


        recordAudit(

            "RESULTS PROCESSED",

            `${students.length} students and ${subjects.length} subjects processed.`,

            "System"

        );


        renderReview(processed);


        document.getElementById("processMessage").textContent =
            "Results processed successfully. Please review before finalising.";


        document.getElementById("reviewSection").scrollIntoView({

            behavior: "smooth"

        });

    };



    // =========================================
    // 17. REVIEW TABS
    // =========================================

    document.querySelectorAll(".tab-button").forEach(button => {

        button.onclick = () => {

            document.querySelectorAll(".tab-button").forEach(item => {

                item.classList.remove("active");

            });


            button.classList.add("active");


            document.querySelectorAll(".tab-content").forEach(section => {

                section.hidden = section.id !== button.dataset.tab;

            });

        };

    });



    // =========================================
    // 18. RETURN TO EDIT MARKS
    // =========================================

    document.getElementById("returnToMarks").onclick = () => {

        if (lock?.locked) {

            alert("Results are locked. Ordinary editing is disabled.");

            return;

        }


        const confirmed = confirm(

            "Return to marks entry? You can edit marks and process the results again."

        );


        if (!confirmed) return;


        window.location.href = "mark-entry.html";

    };



    // =========================================
    // 19. FINALISE RESULTS
    // =========================================

    document.getElementById("finaliseButton").onclick = () => {

        if (!processed) {

            alert("Process results first.");

            return;

        }


        if (lock?.locked) {

            alert("Results are already locked.");

            return;

        }


        const confirmed = confirm(

            "Finalise these results? This confirms that the calculated results have been reviewed and approved."

        );


        if (!confirmed) return;


        processed.finalised = true;

        processed.finalisedAt = new Date().toISOString();

        processed.status = "finalised";


        writeJSON(processedKey, processed);


        recordAudit(

            "RESULTS FINALISED",

            "Results were reviewed and finalised.",

            "Authorised user"

        );


        document.getElementById("reviewMessage").textContent =
            "Results successfully finalised. You can now lock them.";


        document.getElementById("lockButton").disabled = false;

        document.getElementById("finaliseButton").disabled = true;

    };



    // =========================================
    // 20. LOCK RESULTS
    // =========================================

    document.getElementById("lockButton").onclick = () => {

        if (!processed || !processed.finalised) {

            alert("Finalise results before locking.");

            return;

        }


        const confirmed = confirm(

            "Lock these results? Ordinary editing will be prevented. Corrections will require an authorised process and an audit record."

        );


        if (!confirmed) return;


        lock = {

            locked: true,

            lockedAt: new Date().toISOString(),

            processedId: processed.id

        };


        writeJSON(lockKey, lock);


        processed.locked = true;

        processed.status = "locked";

        writeJSON(processedKey, processed);


        recordAudit(

            "RESULTS LOCKED",

            "Results were locked. Ordinary editing is now disabled.",

            "Authorised user"

        );


        document.getElementById("lockInformation").hidden = false;


        document.getElementById("lockButton").disabled = true;


        document.getElementById("finaliseButton").disabled = true;


        document.getElementById("reviewMessage").textContent =
            "Results have been locked successfully.";

    };



    // =========================================
    // 21. INITIAL PAGE STATE
    // =========================================

    function initialise() {

        if (!students.length || !subjects.length) {

            document.getElementById("completionMessage").textContent =

                "No registered students or subjects were found. Please check your class registration and subject setup.";


            document.getElementById("completionMessage").className =
                "notice notice-danger";


            document.getElementById("processButton").disabled = true;

        } else {

            renderCompletion();

        }


        if (processed) {

            renderReview(processed);

        }


        if (lock?.locked) {

            document.getElementById("lockInformation").hidden = false;

            document.getElementById("lockButton").disabled = true;

            document.getElementById("finaliseButton").disabled = true;

        } else {

            document.getElementById("lockButton").disabled =

                !processed?.finalised;

        }


        if (processed?.finalised) {

            document.getElementById("finaliseButton").disabled = true;

        }


        renderAudit();

    }


    initialise();


});