# Expense Planner Application

## Overview

This is a full-stack expense tracking and financial planning application built with React, Express, and PostgreSQL. The application allows users to manage their income and expenses, view financial summaries, and track spending patterns through various dashboard components. It features a modern UI built with shadcn/ui components and provides real-time financial insights.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React with TypeScript and Vite for fast development and building
- **UI Library**: shadcn/ui components built on Radix UI primitives for accessible, modern interface
- **Styling**: Tailwind CSS with custom design system using CSS variables for theming
- **State Management**: React Query (TanStack Query) for server state management and caching
- **Routing**: Wouter for lightweight client-side routing
- **Form Handling**: React Hook Form with Zod validation for type-safe form management

### Backend Architecture
- **Runtime**: Node.js with Express.js framework
- **Language**: TypeScript with ES modules
- **API Design**: RESTful API endpoints for CRUD operations on transactions
- **Error Handling**: Centralized error middleware with structured error responses
- **Request Logging**: Custom middleware for API request/response logging

### Data Storage
- **Database**: PostgreSQL with Neon serverless database
- **ORM**: Drizzle ORM for type-safe database operations and migrations
- **Schema**: Shared schema definitions between client and server using Zod for validation
- **Storage Interface**: Abstracted storage layer with in-memory fallback for development

### Key Features
- **Transaction Management**: Full CRUD operations for income/expense tracking
- **Financial Dashboard**: Real-time summaries with monthly income, expenses, and balance calculations
- **Category Breakdown**: Visual spending analysis by expense categories
- **Running Balance**: Transaction ledger with calculated running balances
- **Form Validation**: Type-safe data validation using Zod schemas
- **Responsive Design**: Mobile-first responsive layout with adaptive components

### Project Structure
- `/client` - React frontend application with Vite build system
- `/server` - Express backend with TypeScript
- `/shared` - Common types, schemas, and utilities shared between frontend and backend
- Component organization follows domain-driven design with UI components separated from business logic

## External Dependencies

### Database Services
- **Neon Database**: Serverless PostgreSQL database for production data storage
- **Drizzle Kit**: Database migration and schema management tools

### UI and Styling
- **shadcn/ui**: Pre-built accessible UI components
- **Radix UI**: Headless UI primitives for complex components
- **Tailwind CSS**: Utility-first CSS framework
- **Lucide React**: Icon library for consistent iconography

### Development Tools
- **Vite**: Fast build tool and development server
- **TypeScript**: Type safety across the entire application
- **ESBuild**: Fast JavaScript bundler for production builds
- **PostCSS**: CSS processing for Tailwind and autoprefixing

### Client-Side Libraries
- **React Query**: Server state management and caching
- **React Hook Form**: Form state management
- **Wouter**: Lightweight routing solution
- **date-fns**: Date manipulation and formatting utilities

### Validation and Type Safety
- **Zod**: Runtime type validation and schema definition
- **drizzle-zod**: Integration between Drizzle ORM and Zod validation

The architecture emphasizes type safety, developer experience, and maintainability through shared schemas, comprehensive validation, and modern tooling.