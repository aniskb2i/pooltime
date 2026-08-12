'use client';
import axios, { AxiosInstance, AxiosRequestConfig } from "axios";
import { getSession, signOut } from "next-auth/react";

export const api = axios.create({
    baseURL: `${process.env.NEXT_PUBLIC_ROOT_URL}/api`,
    timeout: 10000,
    timeoutErrorMessage: "Problème de connexion au serveur!"
});

class Api {

    api: AxiosInstance;

    constructor() {
        this.api = api;
        this.api.interceptors.request.use(async (config) => {
            const session = await getSession();
            if (session?.user.accessToken)
                config.headers.Authorization = `Bearer ${session?.user.accessToken}`;
            return config;
        }, (error) => {
            return Promise.reject(error);
        });

        this.api.interceptors.response.use((response) => response,
            async (error) => {
                if (error.response && error.response.status === 401) {
                    signOut();
                }
                return Promise.reject(error);
            }
        );
    }

    fetchData(url: string, config: AxiosRequestConfig) {
        return this.api.get(url, config);
    };

    postData = (url: string, data: any, config: AxiosRequestConfig) => {
        return this.api.post(url, data, config);
    };
}

export const ApiService = new Api();