import { Page, Locator, expect} from '@playwright/test';
import { env } from '../utils/env';

export class AddToCartPage {
    readonly page:Page;
    readonly addToCartSelector : Locator;
    readonly removeCartSelector : Locator;
    readonly cartNumberSelector: Locator;
    readonly cartTitleSelector :Locator;
    readonly cartQtySelector :Locator;
    readonly cartDescSelector :Locator;
    readonly continueShoppingSelector: Locator;
    readonly cartQty: Locator;
    readonly checkoutSelector: Locator;
    readonly productTitleSelector: Locator;
    readonly productDescSelector: Locator;
    readonly productAmtSelector: Locator;
    readonly informationTitleSelectcor: Locator;
    readonly cancelSelector: Locator;
    readonly continueSelector: Locator;
    readonly firstNameSelector: Locator;
    readonly lastNameSelector: Locator;
    readonly postalCodeSelector: Locator;

    readonly paymentSelector: Locator;
    readonly shippingSelector: Locator;
    readonly totalSelector: Locator;

    readonly subtotalSelector: Locator;
    readonly taxSelector: Locator;
    readonly grandtotalSelector: Locator;

    readonly finishSelecctor: Locator;

    readonly completeSelector: Locator;
    readonly completeTextSelector: Locator;
    readonly backSelector: Locator;  

    constructor(page:Page) {
        this.page = page;
        this.addToCartSelector = page.locator("#add-to-cart-sauce-labs-backpack");
        this.removeCartSelector = page.locator("#remove-sauce-labs-backpack");
        this.cartNumberSelector = page.locator(".shopping_cart_badge");
        this.cartTitleSelector = page.locator("[data-test='title']")

        this.cartQtySelector = page.locator(".cart_quantity_label")
        this.cartDescSelector = page.locator(".cart_desc_label")
        this.continueShoppingSelector = page.locator("#continue-shopping")
        this.cartQty = page.locator(".cart_quantity");
        this.checkoutSelector = page.locator("#checkout")

        this.productTitleSelector = page.locator("#item_4_title_link")
        this.productDescSelector = page.locator(".inventory_item_desc");
        this.productAmtSelector = page.locator(".inventory_item_price")
        this.informationTitleSelectcor = page.locator(".title")

        this.cancelSelector = page.locator("#cancel")
        this.continueSelector = page.locator("#continue")

        this.firstNameSelector = page.locator("#first-name")
        this.lastNameSelector = page.locator("#last-name")
        this.postalCodeSelector = page.locator("#postal-code")

        this.paymentSelector = page.locator("[data-test='payment-info-label']")
        this.shippingSelector = page.locator("[data-test='shipping-info-label']")
        this.totalSelector = page.locator("[data-test='total-info-label']")


        this.subtotalSelector = page.locator("[data-test='subtotal-label']")
        this.taxSelector = page.locator("[data-test='tax-label']")
        this.grandtotalSelector = page.locator("[data-test='total-label']")

        this.finishSelecctor = page.locator("#finish")

        this.completeSelector = page.locator(".complete-header");
        this.completeTextSelector = page.locator(".complete-text");

        this.backSelector = page.locator("#back-to-products");
        

    }

    async assertAddToCartLabel(expected){
        await expect(this.addToCartSelector).toHaveText(expected);
    }

    async assertRemoveCartLabel(expected){
        await expect(this.removeCartSelector).toHaveText(expected);
    }

    async clickAddToCart(){
        await this.addToCartSelector.click();
    }

    async assertCartNumber(expected){
        await expect(this.cartNumberSelector).toHaveText(expected);
    }

    async clickAddToCartIcon(){
        await this.cartNumberSelector.click();
    }


    async assertCartTitleLabel(expected){
        await expect(this.cartTitleSelector).toHaveText(expected);
    }


    async assertCartQtyLabel(expected){
        await expect(this.cartQtySelector).toHaveText(expected);
    }


    async assertCartDescLabel(expected){
        await expect(this.cartDescSelector).toHaveText(expected);
    }

    async assertContinueShoppingLabel(expected){
        await expect(this.continueShoppingSelector).toHaveText(expected);
    }

    async assertCartQuantityLabel(expected){
        await expect(this.cartQty).toHaveText(expected);
    }

    async assertCheckoutLabel(expected){
        await expect(this.checkoutSelector).toHaveText(expected);
    }

    async assertProductTitleLabel(expected){
        await expect(this.productTitleSelector).toHaveText(expected);
    }
    async assertProductDescLabel(expected){
        await expect(this.productDescSelector).toHaveText(expected);
    }
    async assertProductAmtLabel(expected){
        await expect(this.productAmtSelector).toHaveText(expected);
    }

    async clickCheckoutButton(){
        await this.checkoutSelector.click();
    }

    async assertInformationTitle(expected){
        await expect(this.informationTitleSelectcor).toHaveText(expected);
    }


    async assertCancelLabel(expected){
        await expect(this.cancelSelector).toHaveText(expected);
    }
    
    async assertContinueLabel(expected){
        await expect(this.continueSelector).toHaveAttribute('value', expected);
    }

    async enterFirstName(firstname: string){
        await this.firstNameSelector.fill(firstname);
    }

    async enterLastName(lastname: string){
        await this.lastNameSelector.fill(lastname);
    }

    async enterPostalCode(postalcode:string){
        await this.postalCodeSelector.fill(postalcode);
    }

    async enterUserDetails(){
        await this.enterFirstName(env.checkoutFirstName);
        await this.enterLastName(env.checkoutLastName);
        await this.enterPostalCode(env.checkoutPostalCode);
    }

    async clickContinue(){
        await this.continueSelector.click();
    }


    async assertPaymentInformation(expected){
        await expect(this.paymentSelector).toHaveText(expected);
    }

    async assertShippingInformation(expected){
        await expect(this.shippingSelector).toHaveText(expected);
    }

    async assertTotal(expected){
        await expect(this.totalSelector).toHaveText(expected);
    }

    async assertSubTotal(expected){
        await expect(this.subtotalSelector).toHaveText(expected);
    }

    async assertTax(expected){
        await expect(this.taxSelector).toHaveText(expected);
    }

    async assertGrandTotal(expected){
        await expect(this.grandtotalSelector).toHaveText(expected);
    }

    async assertFinish(expected){
        await expect(this.finishSelecctor).toHaveText(expected);
    }

    async clickFinish(){
        const value = await this.finishSelecctor.click();
    }


    async assertComplete(expected){
        await expect(this.completeSelector).toHaveText(expected);
    }

    async assertCompleteText(expected){
        await expect(this.completeTextSelector).toHaveText(expected);
    }

    async assertBackText(expected){
        await expect(this.backSelector).toHaveText(expected);
    }

    async clickBackHome(){
        const value = await this.backSelector.click();
    }

}