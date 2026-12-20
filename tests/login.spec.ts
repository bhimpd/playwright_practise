import {test,expect} from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';
import { HomePage } from '../pages/HomePage';
import { ProductPage } from '../pages/ProductPage';
import { AddToCartPage } from '../pages/AddToCartPage';


import productData from '../data/productDetails.json';


test.describe("SauceDemo - logged in user", () => {

    test.beforeEach("Login", async({page})=>{
        const login = new LoginPage(page);

        await login.goto('/');
        await login.logoAssert();

        const title = await page.title();
        console.log("title :: ",title);
        await expect(page).toHaveTitle(title);

        await login.loginSuccess();

        await login.assertDashboardPage("/inventory.html");

    });


    test.describe("Login", () => {

        test("Test Login funtionality Successfully", async ({page}) =>{
            await expect(page).toHaveURL("/inventory.html");
            await page.waitForTimeout(5000);
        });

    });


    test.describe("Home page", () => {

        test("Side menu assertion", async({page}) => {
            const homePage = new HomePage(page);

            await homePage.clickHamburgerButton();
            await homePage.assertSideMenusItems();
            await page.waitForTimeout(5000);
        });

        test("Assert the footer", async ({page})=>{
            const homePage = new HomePage(page);

            await homePage.footerText();
            await page.waitForTimeout(5000);
        });

        test("Assert the social media text and links", async({page}) =>{
            const homePage = new HomePage(page);

            await homePage.assertSocialLinks();
            await page.waitForTimeout(5000);
        });

    });


    test.describe("Products", () => {

        test("Assert each product on listing and detail page", async ({ page }) => {
            const productPage = new ProductPage(page);

            const sortedProducts = [...productData].sort((a, b) => a.name.localeCompare(b.name));

            const cards = productPage.getProductCards();
            await expect(cards).toHaveCount(sortedProducts.length);

            for (let i = 0; i < sortedProducts.length; i++) {
                const { name, details, price, image } = sortedProducts[i];
                const formattedPrice = `$${price}`;

                // Assert on listing card
                await productPage.assertTitle(i, name);
                await productPage.assertDescription(i, details);
                await productPage.assertPrice(i, formattedPrice);
                await productPage.assertImage(i, image);

                // Go to details
                await productPage.clickProduct(i);

                // Assert on detail page
                await productPage.assertDetailTitle(name);
                await productPage.assertDetailDescription(details);
                await productPage.assertDetailPrice(formattedPrice);
                await productPage.assertDetailImage(image);

                // Back to listing
                await productPage.goBack();
            }
            await page.waitForTimeout(5000);
        });

    });


    test.describe("Cart and Checkout", () => {

        test("Add the product to the cart", async({ page })=> {
            const addtocart = new AddToCartPage(page);
            const login = new LoginPage(page);

            // Inventory page
            await addtocart.assertAddToCartLabel("Add to cart");
            await addtocart.clickAddToCart();
            await addtocart.assertRemoveCartLabel("Remove");
            await addtocart.assertCartNumber("1");
            await addtocart.clickAddToCartIcon();

            // Cart page
            await login.assertDashboardPage("/cart.html");
            await addtocart.assertCartTitleLabel("Your Cart");
            await addtocart.assertCartQtyLabel("QTY");
            await addtocart.assertCartDescLabel("Description");
            await addtocart.assertContinueShoppingLabel("Continue Shopping");
            await addtocart.assertCartQuantityLabel("1");
            await addtocart.assertRemoveCartLabel("Remove");

            await addtocart.assertProductTitleLabel("Sauce Labs Backpack");
            await addtocart.assertProductDescLabel("carry.allTheThings() with the sleek, streamlined Sly Pack that melds uncompromising style with unequaled laptop and tablet protection.");
            await addtocart.assertProductAmtLabel("$29.99");

            await addtocart.assertCheckoutLabel("Checkout");
            await addtocart.clickCheckoutButton();

            // Checkout: your information
            await login.assertDashboardPage("/checkout-step-one.html");

            await addtocart.assertInformationTitle("Checkout: Your Information");
            await addtocart.assertCancelLabel("Cancel");
            await addtocart.assertContinueLabel("Continue");
            await page.waitForTimeout(2000);

            await addtocart.enterUserDetails();
            await addtocart.clickContinue();

            // Checkout: overview
            await login.assertDashboardPage("/checkout-step-two.html");

            await addtocart.assertPaymentInformation("Payment Information:");
            await addtocart.assertShippingInformation("Shipping Information:");
            await addtocart.assertTotal("Price Total");

            await addtocart.assertSubTotal("Item total: $29.99");
            await addtocart.assertTax("Tax: $2.40");
            await addtocart.assertGrandTotal("Total: $32.39");
            await addtocart.assertFinish("Finish");
            await addtocart.clickFinish();

            // Checkout: complete
            await login.assertDashboardPage("/checkout-complete.html");

            await addtocart.assertComplete("Thank you for your order!");
            await addtocart.assertCompleteText("Your order has been dispatched, and will arrive just as fast as the pony can get there!");
            await addtocart.assertBackText("Back Home");
            await addtocart.clickBackHome();

            await login.assertDashboardPage("/inventory.html");

            await page.waitForTimeout(5000);
        });

    });

});
