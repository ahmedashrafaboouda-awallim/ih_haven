#!/bin/bash

# ==============================================================================
# Gaza Rebuild OS (RahmaCare) - System Control CLI
# ==============================================================================
# This script acts as a unified system manager for the workspace.
# It assists developers and administrators in initializing, configuring,
# testing, compiling, and running Gaza Rebuild OS with ease.
# ==============================================================================

# Color codes
RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
MAGENTA='\033[0;35m'
NC='\033[0;37m' # No Color
BOLD='\033[1m'

# Default database configuration
DEFAULT_DB_URL="postgres://localhost:5432/rahmacare"
export DATABASE_URL="${DATABASE_URL:-$DEFAULT_DB_URL}"

# Header print function
print_header() {
    clear
    echo -e "${CYAN}${BOLD}======================================================================${NC}"
    echo -e "${MAGENTA}${BOLD}         🌐 GAZA REBUILD OS (RAHMACARE) - CONTROL SYSTEM 🌐${NC}"
    echo -e "${CYAN}${BOLD}======================================================================${NC}"
    echo -e "${CYAN}Current Database URL: ${YELLOW}$DATABASE_URL${NC}"
    echo -e "${CYAN}${BOLD}======================================================================${NC}"
    echo ""
}

# Footer print function
print_footer() {
    echo ""
    echo -e "${CYAN}${BOLD}======================================================================${NC}"
    echo ""
}

# Print status check
check_status() {
    print_header
    echo -e "${BOLD}📋 System Status Report:${NC}"
    echo ""
    
    # 1. Check Node.js
    if command -v node >/dev/null 2>&1; then
        echo -e "  ✅ ${GREEN}Node.js version:${NC} $(node -v)"
    else
        echo -e "  ❌ ${RED}Node.js is not installed${NC}"
    fi

    # 2. Check PNPM
    if command -v pnpm >/dev/null 2>&1; then
        echo -e "  ✅ ${GREEN}pnpm version:${NC} $(pnpm -v)"
    else
        echo -e "  ❌ ${RED}pnpm is not installed${NC}"
    fi

    # 3. Check Postgres connection
    echo -e "  🔄 ${BLUE}Checking PostgreSQL Connection...${NC}"
    if command -v pg_isready >/dev/null 2>&1; then
        if pg_isready -h localhost >/dev/null 2>&1; then
            echo -e "  ✅ ${GREEN}PostgreSQL Server is up & running locally.${NC}"
        else
            echo -e "  ⚠️  ${YELLOW}pg_isready check failed or server is not on default port.${NC}"
        fi
    fi

    # Test connection with psql or node script
    node -e "
    import pg from 'pg';
    const client = new pg.Client({ connectionString: '$DATABASE_URL' });
    client.connect()
        .then(() => {
            console.log('  ✅ \x1b[32mSuccessfully connected to Database via URL.\x1b[0m');
            return client.query('SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = \'public\';');
        })
        .then((res) => {
            console.log('  ✅ \x1b[32mTables found in Database:\x1b[0m ' + res.rows[0].count);
            client.end();
            process.exit(0);
        })
        .catch((err) => {
            console.log('  ❌ \x1b[31mDatabase Connection Error:\x1b[0m ' + err.message);
            process.exit(1);
        });
    " 2>/dev/null
    
    if [ $? -ne 0 ]; then
        echo -e "  ⚠️  ${YELLOW}Note: Ensure PostgreSQL is running and database 'rahmacare' exists.${NC}"
    fi

    # 4. Check active ports
    echo ""
    echo -e "${BOLD}🔌 Network Ports Listening Status:${NC}"
    for port in 3000 5173; do
        if lsof -i :$port >/dev/null 2>&1; then
            echo -e "  🟢 ${GREEN}Port $port is active${NC} ($(lsof -i :$port | tail -n 1 | awk '{print $1}'))"
        else
            echo -e "  ⚪ ${CYAN}Port $port is available / idle${NC}"
        fi
    done

    print_footer
    read -p "Press Enter to return to menu..." temp
}

# Run database setup & migrations
setup_database() {
    print_header
    echo -e "${BOLD}🗄️  Setting Up Database & Migrations:${NC}"
    echo ""
    
    echo -e "${BLUE}1. Compiling workspace dependencies...${NC}"
    pnpm run build
    
    if [ $? -ne 0 ]; then
        echo -e "❌ ${RED}Failed to build workspace libraries. See logs above.${NC}"
        print_footer
        read -p "Press Enter to return to menu..." temp
        return 1
    fi
    
    echo -e "${BLUE}2. Running migrations on PostgreSQL database...${NC}"
    pnpm --filter @workspace/db run migrate
    
    if [ $? -ne 0 ]; then
        echo -e "❌ ${RED}Failed to apply Drizzle database migrations. Ensure DATABASE_URL is correct.${NC}"
        print_footer
        read -p "Press Enter to return to menu..." temp
        return 1
    fi
    echo -e "✅ ${GREEN}Migrations applied successfully.${NC}"
    
    echo -e "${BLUE}3. Seeding default tables and mock records...${NC}"
    pnpm --filter @workspace/scripts run seed
    
    if [ $? -ne 0 ]; then
         echo -e "❌ ${RED}Failed to seed base data.${NC}"
    else
         echo -e "✅ ${GREEN}Standard seed completed successfully.${NC}"
    fi

    echo -e "${BLUE}4. Seeding 'Nas to Nas' white-labeled portal configurations...${NC}"
    pnpm --filter @workspace/db exec tsx ../../scripts/src/setup-nas-to-nas.ts
    
    if [ $? -ne 0 ]; then
         echo -e "❌ ${RED}Failed to seed 'Nas to Nas' enterprise configurations.${NC}"
    else
         echo -e "✅ ${GREEN}Nas to Nas configurations & admin users successfully registered.${NC}"
         echo -e "${CYAN}   - Admin Account: ${BOLD}admin@nastonas.org${NC}"
         echo -e "${CYAN}   - Admin Password: ${BOLD}NasToNas2026!${NC}"
         echo -e "${CYAN}   - Portal Domain Hint: ${BOLD}nastonas.org${NC}"
         echo -e "${CYAN}   - White-label Theme HSL: ${BOLD}Sunset Orange / Terracotta${NC}"
    fi
    
    print_footer
    read -p "Press Enter to return to menu..." temp
}

# Run tests
run_tests() {
    print_header
    echo -e "${BOLD}🧪 Running System Test Suites:${NC}"
    echo ""
    
    pnpm test
    
    if [ $? -eq 0 ]; then
        echo ""
        echo -e "✅ ${GREEN}SUCCESS: All tests passed with flying colors!${NC}"
    else
        echo ""
        echo -e "❌ ${RED}FAILURE: Some tests in the suite failed. Please check the logs above.${NC}"
    fi
    
    print_footer
    read -p "Press Enter to return to menu..." temp
}

# Run typechecking
run_typecheck() {
    print_header
    echo -e "${BOLD}🔎 Running Workspace Typechecking:${NC}"
    echo ""
    
    pnpm run typecheck
    
    if [ $? -eq 0 ]; then
        echo ""
        echo -e "✅ ${GREEN}SUCCESS: All TypeScript files compiled cleanly without errors!${NC}"
    else
        echo ""
        echo -e "❌ ${RED}FAILURE: Type checking identified compilation issues.${NC}"
    fi
    
    print_footer
    read -p "Press Enter to return to menu..." temp
}

# Build for production
compile_production() {
    print_header
    echo -e "${BOLD}🏗️  Compiling Production Builds:${NC}"
    echo ""
    
    pnpm run build
    
    if [ $? -eq 0 ]; then
        echo ""
        echo -e "✅ ${GREEN}SUCCESS: Web application & API Server successfully compiled for production!${NC}"
    else
        echo ""
        echo -e "❌ ${RED}FAILURE: Compilation failed.${NC}"
    fi
    
    print_footer
    read -p "Press Enter to return to menu..." temp
}

# Bootstrap manual admin
bootstrap_admin() {
    print_header
    echo -e "${BOLD}👤 Bootstrapping Super Admin User:${NC}"
    echo ""
    
    pnpm --filter @workspace/scripts run bootstrap-admin
    
    print_footer
    read -p "Press Enter to return to menu..." temp
}

# Launch dev servers
launch_dev() {
    print_header
    echo -e "${BOLD}🚀 Launching Dev Environment:${NC}"
    echo -e "${CYAN}Concurrently spinning up api-server (Port 3000) & frontend (Port 5173)...${NC}"
    echo ""
    
    # Run only the web stack concurrently. The Expo mobile app and the
    # pitch/sandbox artifacts depend on Replit-only env vars ($REPLIT_*, $PORT)
    # and would fail fast under --parallel, killing the whole run.
    pnpm --parallel --filter @workspace/api-server --filter @workspace/rahma-care dev
}

# Main menu loop
while true; do
    print_header
    echo -e "${BOLD}Main Actions Menu:${NC}"
    echo -e "  [1] 📊 Check System & Database Status"
    echo -e "  [2] 🗄️  Setup/Migrate & Seed Database (Base & Nas to Nas)"
    echo -e "  [3] 🧪 Run All Integration Tests"
    echo -e "  [4] 🔎 Run Workspace Typechecking"
    echo -e "  [5] 🏗️  Compile All Packages for Production"
    echo -e "  [6] 👤 Register/Bootstrap Super Admin"
    echo -e "  [7] 🚀 Launch Local Development Servers (Concurrent)"
    echo -e "  [q] 🚪 Exit Control CLI"
    echo ""
    read -p "Select action [1-7 or q]: " choice
    
    case $choice in
        1) check_status ;;
        2) setup_database ;;
        3) run_tests ;;
        4) run_typecheck ;;
        5) compile_production ;;
        6) bootstrap_admin ;;
        7) launch_dev; break ;;
        q|Q) echo -e "\n${GREEN}Goodbye!${NC}\n"; exit 0 ;;
        *) echo -e "\n${RED}Invalid option, try again...${NC}"; sleep 1.5 ;;
    esac
done
