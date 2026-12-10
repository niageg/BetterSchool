/* ==================================
   BETTERRESULTS APPLICATION
================================== */


/* ==================================
   ELEMENT SELECTORS
================================== */

const profileBtn =
    document.getElementById("profileBtn");

const profileDropdown =
    document.getElementById("profileDropdown");

const notificationBtn =
    document.getElementById("notificationBtn");

const notificationDropdown =
    document.getElementById("notificationDropdown");

const moreBtn =
    document.getElementById("moreBtn");

const mobileMoreMenu =
    document.getElementById("mobileMoreMenu");


/* ==================================
   DROPDOWN MANAGEMENT
================================== */

function closeAllDropdowns() {

    profileDropdown.classList.remove("show");

    notificationDropdown.classList.remove("show");

    mobileMoreMenu.classList.remove("show");

}


/* PROFILE DROPDOWN */

profileBtn.addEventListener("click", function(event) {

    event.stopPropagation();

    const isOpen =
        profileDropdown.classList.contains("show");

    closeAllDropdowns();

    if (!isOpen) {

        profileDropdown.classList.add("show");

    }

});


/* NOTIFICATION DROPDOWN */

notificationBtn.addEventListener("click", function(event) {

    event.stopPropagation();

    const isOpen =
        notificationDropdown.classList.contains("show");

    closeAllDropdowns();

    if (!isOpen) {

        notificationDropdown.classList.add("show");

    }

});


/* MOBILE MORE MENU */

moreBtn.addEventListener("click", function(event) {

    event.stopPropagation();

    const isOpen =
        mobileMoreMenu.classList.contains("show");

    closeAllDropdowns();

    if (!isOpen) {

        mobileMoreMenu.classList.add("show");

    }

});


/* CLOSE DROPDOWNS ON OUTSIDE CLICK */

document.addEventListener("click", function(event) {

    if (!event.target.closest(".dropdown-wrapper") &&
        !event.target.closest("#moreBtn") &&
        !event.target.closest("#mobileMoreMenu")) {

        closeAllDropdowns();

    }

});


/* ==================================
   NAVIGATION MANAGEMENT
================================== */

const navigationLinks = document.querySelectorAll(
    ".nav-link, .bottom-nav-link"
);


navigationLinks.forEach(function(link) {

    link.addEventListener("click", function() {

        if (link.tagName === "BUTTON") {
            return;
        }

        navigationLinks.forEach(function(item) {

            item.classList.remove("active");

        });

        const target = link.getAttribute("href");

        if (target) {

            document.querySelectorAll(
                `a[href="${target}"].nav-link, a[href="${target}"].bottom-nav-link`
            ).forEach(function(item) {

                item.classList.add("active");

            });

        }

        closeAllDropdowns();

    });

});


/* ==================================
   QUICK ACTION FEEDBACK
================================== */

const actionCards = document.querySelectorAll(
    ".action-card, .stat-card"
);

function showMessage(message) {

    let toast = document.getElementById("toastMessage");

    if (!toast) {

        toast = document.createElement("div");

        toast.id = "toastMessage";

        document.body.appendChild(toast);

    }

    toast.textContent = message;

    toast.className = "toast-show";

    clearTimeout(window.toastTimer);

    window.toastTimer = setTimeout(function() {

        toast.classList.remove("toast-show");

    }, 3000);

}


/* ==================================
   HANDLE UNIMPLEMENTED MODULE LINKS
================================== */

document.querySelectorAll('a[href^="#"]').forEach(function(link) {

    link.addEventListener("click", function(event) {

        const target = link.getAttribute("href");

        if (!target || target === "#dashboard" || target === "#help") {
            return;
        }

        const existingSection = document.querySelector(target);

        if (!existingSection) {

            event.preventDefault();

            const name = link.innerText.trim().replace(/\s+/g, " ");

            showMessage(
                name + " module will be available in its development phase."
            );

        }

    });

});


/* ==================================
   LOGOUT FUNCTION
================================== */

function logout() {

    const confirmation = confirm(
        "Are you sure you want to log out of BetterResults?"
    );

    if (confirmation) {

        showMessage("Logout functionality will connect to the authentication system.");

    }

}


document.getElementById("logoutBtn")
    .addEventListener("click", logout);


document.getElementById("mobileLogoutBtn")
    .addEventListener("click", logout);


/* ==================================
   NAVIGATION KEYBOARD ACCESSIBILITY
================================== */

document.addEventListener("keydown", function(event) {

    if (event.key === "Escape") {

        closeAllDropdowns();

    }

});


/* ==================================
   APPLICATION INITIALISATION
================================== */

document.addEventListener("DOMContentLoaded", function() {

    console.log("BetterResults Teacher Dashboard loaded.");

    console.log("Academic Session: 2026/2027");

    console.log("Welcome to BetterResults!");

});