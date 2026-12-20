// Reads a required value from .env and fails fast with a clear message if it is missing.
function required(name: string): string {
    const value = process.env[name];
    if (!value) {
        throw new Error(`Missing environment variable "${name}". Copy .env_example to .env and fill it in.`);
    }
    return value;
}

export const env = {
    baseUrl: required('BASE_URL'),
    aboutUrl: required('ABOUT_URL'),

    username: required('SAUCE_USERNAME'),
    password: required('SAUCE_PASSWORD'),
    invalidPassword: required('SAUCE_INVALID_PASSWORD'),

    checkoutFirstName: required('CHECKOUT_FIRST_NAME'),
    checkoutLastName: required('CHECKOUT_LAST_NAME'),
    checkoutPostalCode: required('CHECKOUT_POSTAL_CODE'),
};
