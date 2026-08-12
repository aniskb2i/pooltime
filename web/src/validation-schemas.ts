import * as Yup from 'yup';

export const SigninSchema = Yup.object().shape({
    username: Yup.string().required("Username is required"),
    password: Yup.string().required("Password is required")
});

export const userSchema = Yup.object().shape({
    fullname: Yup.string().required("Required field"),
    username: Yup.string().required("Required field"),
    password: Yup.string().required("Required field")
});