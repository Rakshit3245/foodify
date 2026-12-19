"""Run a real registration-to-order browser flow against the disposable QA API.

Start the QA Django API and frontend as documented in docs/plans/plan-10-test-automation.md.
The script creates throwaway customer/admin accounts and saves responsive screenshots under .qa.
"""
import json
import os
import secrets
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support import expected_conditions as expected
from selenium.webdriver.support.ui import WebDriverWait


ROOT = Path(__file__).resolve().parent
FRONTEND_URL = os.environ.get("FOODIFY_QA_FRONTEND_URL", "http://127.0.0.1:3001").rstrip("/")
OUTPUT_DIR = ROOT / ".qa" / "browser-review" / datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
VIEWPORTS = ((390, 844, "phone"), (768, 1024, "tablet"), (1440, 1000, "desktop"))


def wait_for(driver, condition, timeout=20):
    return WebDriverWait(driver, timeout).until(condition)


def set_value(driver, element_id, value):
    field = wait_for(driver, expected.visibility_of_element_located((By.ID, element_id)))
    field.clear()
    field.send_keys(value)


def visible_control_accessibility_gaps(driver):
    return driver.execute_script(
        """
        return [...document.querySelectorAll('button, a, input, textarea, select')]
          .filter((node) => node.getClientRects().length)
          .filter((node) => {
            if (node.matches('input[type="hidden"]')) return false;
            const label = node.getAttribute('aria-label') || node.getAttribute('title') ||
              node.innerText || node.querySelector('img[alt]')?.getAttribute('alt') ||
              (node.labels?.length && [...node.labels].map((label) => label.innerText).join(' ')) ||
              (node.id && document.querySelector(`label[for="${CSS.escape(node.id)}"]`)?.innerText);
            return !label || !label.trim();
          })
          .map((node) => `${node.tagName.toLowerCase()}${node.id ? `#${node.id}` : ''}`);
        """
    )


def create_qa_admin():
    os.environ["DJANGO_SETTINGS_MODULE"] = "qa_customer_settings"
    if str(ROOT) not in sys.path:
        sys.path.insert(0, str(ROOT))
    import django

    django.setup()
    from account.models import User

    identity = uuid.uuid4().hex
    email = f"qa-admin-{identity}@example.test"
    phone = f"{int(identity[:10], 16) % 10_000_000_000:010d}"
    password = secrets.token_urlsafe(24)
    admin = User.objects.create_user(
        email=email,
        name="Foodify QA Admin",
        password=password,
        phone_number=phone,
        role="admin",
    )
    admin.is_admin = True
    admin.save(update_fields=["is_admin"])
    return email, password


def review_viewports(driver, screen_name, report):
    for width, height, label in VIEWPORTS:
        driver.execute_cdp_cmd(
            "Emulation.setDeviceMetricsOverride",
            {"width": width, "height": height, "deviceScaleFactor": 1, "mobile": width < 600},
        )
        driver.execute_script("window.scrollTo(0, 0)")
        wait_for(driver, lambda browser: browser.execute_script("return window.innerWidth") == width)
        overflow = driver.execute_script(
            "return document.documentElement.scrollWidth > document.documentElement.clientWidth + 1"
        )
        screenshot = OUTPUT_DIR / f"{screen_name}-{label}.png"
        driver.save_screenshot(str(screenshot))
        report["viewports"].append({
            "screen": screen_name,
            "name": label,
            "width": width,
            "height": height,
            "horizontal_overflow": overflow,
        })
        report["screenshots"].append(str(screenshot))


def main():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    identity = uuid.uuid4().hex
    email = f"qa-{identity}@example.test"
    phone = f"{int(identity[:10], 16) % 10_000_000_000:010d}"
    password = "Foodify-QA-2026!"
    address = f"{identity[:8]} QA Street"
    report = {"frontend": FRONTEND_URL, "email": email, "viewports": [], "screenshots": []}

    options = webdriver.EdgeOptions()
    options.add_argument("--headless=new")
    options.add_argument("--disable-gpu")
    options.add_argument("--no-sandbox")
    options.add_argument("--window-size=1440,1000")
    driver = None

    try:
        driver = webdriver.Edge(options=options)
        driver.set_page_load_timeout(30)
        wait = WebDriverWait(driver, 25)
        admin_email, admin_password = create_qa_admin()
        report["admin_email"] = admin_email
        driver.get(f"{FRONTEND_URL}/register")
        set_value(driver, "register-first-name", "Foodify")
        set_value(driver, "register-last-name", "QA")
        set_value(driver, "register-email", email)
        set_value(driver, "register-mobile", phone)
        set_value(driver, "register-password", password)
        set_value(driver, "register-confirm-password", password)
        driver.find_element(By.XPATH, "//button[normalize-space()='Register']").click()
        wait.until(expected.url_contains("/login"))

        set_value(driver, "login-email", email)
        set_value(driver, "login-password", password)
        driver.find_element(By.XPATH, "//button[normalize-space()='Login']").click()
        wait.until(lambda browser: browser.execute_script("return Boolean(localStorage.getItem('access_token'))"))
        wait.until(expected.url_to_be(f"{FRONTEND_URL}/"))

        driver.get(f"{FRONTEND_URL}/profile")
        set_value(driver, "saved-address", address)
        set_value(driver, "saved-country", "India")
        set_value(driver, "saved-state", "Gujarat")
        set_value(driver, "saved-city", "Ahmedabad")
        set_value(driver, "saved-pincode", "380001")
        driver.find_element(By.XPATH, "//button[normalize-space()='Add Location']").click()
        wait.until(lambda browser: "Address added successfully." in browser.find_element(By.TAG_NAME, "body").text)

        driver.get(f"{FRONTEND_URL}/home")
        wait.until(expected.presence_of_element_located((By.CSS_SELECTOR, "button[aria-label='View QA Dhokla']")))
        driver.find_element(By.CSS_SELECTOR, "button[aria-label='View QA Dhokla']").click()
        wait.until(expected.visibility_of_element_located((By.CLASS_NAME, "menu-details")))
        driver.find_element(By.XPATH, "//div[contains(@class,'menu-details')]//button[normalize-space()='ADD']").click()
        wait.until(expected.url_contains("/cart"))
        wait.until(expected.visibility_of_element_located((By.XPATH, "//*[normalize-space()='QA Dhokla']")))
        wait.until(expected.element_to_be_clickable((By.XPATH, "//button[normalize-space()='Checkout']"))).click()
        wait.until(expected.url_contains("/payment"))
        wait.until(expected.visibility_of_element_located((By.CLASS_NAME, "payment_summary")))
        payment_text = driver.find_element(By.CLASS_NAME, "payment_summary").text
        assert "Total payable" in payment_text, "Checkout should show the persisted total before payment."
        assert address in payment_text, "Checkout should show the selected delivery address before payment."
        driver.find_element(By.XPATH, "//button[normalize-space()='Continue']").click()
        wait.until(expected.url_contains("/order"))
        wait.until(expected.visibility_of_element_located((By.XPATH, "//h1[normalize-space()='My Orders']")))
        wait.until(lambda browser: "QA Dhokla" in browser.find_element(By.TAG_NAME, "body").text)
        order_text = driver.find_element(By.TAG_NAME, "body").text
        assert address in order_text, "Order history should preserve the delivery address snapshot."
        assert "Pending" in order_text, "The customer should see the initial fulfillment status."
        order_heading = driver.find_element(By.CSS_SELECTOR, "article.orderitem_box h3").text
        order_id = order_heading.split("#", 1)[-1]
        report["order_id"] = order_id
        report["order_history_verified"] = True

        driver.find_element(By.TAG_NAME, "body").send_keys(Keys.TAB)
        report["keyboard_focus_visible"] = driver.execute_script(
            "const el=document.activeElement; return !!el && el!==document.body && !!el.getClientRects().length;"
        )
        report["accessibility_gaps"] = visible_control_accessibility_gaps(driver)
        review_viewports(driver, "customer-order", report)

        driver.execute_script("localStorage.clear()")
        driver.get(f"{FRONTEND_URL}/login")
        set_value(driver, "login-email", admin_email)
        set_value(driver, "login-password", admin_password)
        driver.find_element(By.XPATH, "//button[normalize-space()='Login']").click()
        wait.until(lambda browser: browser.execute_script("return Boolean(localStorage.getItem('access_token'))"))
        wait.until(expected.presence_of_element_located((By.CSS_SELECTOR, "nav[aria-label='Administrator navigation']")))
        driver.get(f"{FRONTEND_URL}/adminorder")
        wait.until(expected.visibility_of_element_located((By.XPATH, "//button[normalize-space()='Refresh']")))
        admin_order_text = driver.find_element(By.TAG_NAME, "body").text
        assert f"#{order_id}" in admin_order_text, "The admin order table should show the customer order."
        report["admin_order_screen_verified"] = True
        admin_gaps = visible_control_accessibility_gaps(driver)
        report["admin_accessibility_gaps"] = admin_gaps
        review_viewports(driver, "admin-orders", report)

        report["success"] = True
        report_path = OUTPUT_DIR / "results.json"
        report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(json.dumps(report, indent=2))
        if report["accessibility_gaps"] or report["admin_accessibility_gaps"] or not report["keyboard_focus_visible"]:
            raise AssertionError("Keyboard or visible-control accessibility checks failed.")
        if any(viewport["horizontal_overflow"] for viewport in report["viewports"]):
            raise AssertionError("Order history has horizontal overflow at one or more review sizes.")
    except Exception as error:
        report["success"] = False
        error_details = []
        cause = error
        while cause:
            error_details.append(f"{type(cause).__name__}: {cause}")
            cause = cause.__cause__
        report["error"] = " -> ".join(error_details)
        (OUTPUT_DIR / "results.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(json.dumps(report, indent=2))
        if driver:
            driver.save_screenshot(str(OUTPUT_DIR / "failure.png"))
        raise
    finally:
        if driver:
            driver.quit()


if __name__ == "__main__":
    main()
