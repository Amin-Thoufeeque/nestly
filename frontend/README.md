# 🏡 Nestly

> A property rental platform designed to make finding and renting properties simple, convenient, and transparent.

**Nestly** is a full-stack property rental platform currently under development. It connects property owners with guests through a platform where owners can list properties and guests can discover properties that match their needs.

The project is being developed with a focus on clean architecture, secure authentication, scalable backend APIs, and a modern user experience.

---

## 🚧 Development Status

<sub>Nestly is actively under development. The features listed below represent the current development progress.</sub>

### ✅ Completed

- [x] User registration
- [x] Email OTP verification
- [x] User login and authentication
- [x] JWT access and refresh token authentication
- [x] Forgot password and password reset flow
- [x] Role-based user system (Admin, Owner, Guest)
- [x] Property creation for owners
- [x] Property image uploads using Cloudinary
- [x] Property amenities management
- [x] State and district selection
- [x] Property location and details management
- [x] Property creation wizard
- [x] Admin property listing
- [x] Property approval workflow
- [x] Property blocking management
- [x] Property detail API
- [x] Admin user management

### 🔄 Currently In Progress

- [ ] Owner dashboard improvements
- [ ] Property management interface
- [ ] Property approval management interface
- [ ] Guest-facing property discovery
- [ ] Property search and filtering
- [ ] Property detail page UI
- [ ] Booking management system

### 📋 Planned Features

- [ ] Guest booking system
- [ ] Booking availability management
- [ ] Razorpay payment integration
- [ ] Booking cancellation and refund management
- [ ] Guest reviews and ratings
- [ ] AI-powered natural language property search
- [ ] Advanced property filtering
- [ ] Notifications system
- [ ] Responsive optimization
- [ ] Deployment

---

## 🛠️ Tech Stack

### Frontend
- React
- JavaScript
- Tailwind CSS
- Axios
- React Router

### Backend
- Python
- Django
- Django REST Framework
- SimpleJWT

### Database
- PostgreSQL

### Cloud & Services
- Cloudinary — Property image storage
- Razorpay — Planned payment integration

---

## 🏗️ Core Modules

### Authentication & Authorization
- User registration and email verification
- OTP-based verification
- Login and password reset
- JWT authentication
- Role-based access control

### Property Management
- Property creation
- Property details management
- Property image uploads
- Amenities management
- Location management
- Property approval workflow

### Admin Management
- User management
- Property review and approval
- Property blocking
- Administrative property management

### Booking System
<sub>Under development</sub>

- Property booking
- Booking availability
- Payment processing
- Booking management

---

## 📂 Project Structure

```text
Nestly/
├── frontend/
│   └── src/
│       ├── features/
│       ├── components/
│       ├── api/
│       ├── infrastructure/
│       └── ...
│
├── backend/
│   ├── apps/
│   │   ├── accounts/
│   │   ├── properties/
│   │   └── ...
│   ├── config/
│   └── ...
│
└── README.md
```

<sub>The structure is subject to change as development progresses.</sub>

---

## 🎯 Project Goals

- Build a scalable full-stack application.
- Implement secure authentication and authorization.
- Design maintainable REST APIs.
- Build a user-friendly property listing experience.
- Implement a reliable property approval system.
- Integrate secure online payments.
- Explore AI-powered property discovery using natural language.

---

## 📈 Project Progress

Nestly is currently in the **core backend development and frontend integration phase**.

Authentication, property creation, property management foundations, and administrative workflows are being developed. The next major milestone is completing the property discovery experience and implementing the booking workflow.

---

## 👨‍💻 Developer

Developed as a full-stack web development project.

---

<sub>🚀 Nestly — Building a better way to discover and rent properties.</sub>
