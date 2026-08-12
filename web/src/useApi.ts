import axios, { AxiosRequestConfig } from 'axios';
import { getSession, signOut } from 'next-auth/react';
import useSWR, { SWRConfiguration } from 'swr';

const api = axios.create({
    baseURL: `${process.env.NEXT_PUBLIC_ROOT_URL}/api`,
    timeout: 10000,
    timeoutErrorMessage: "Problème de connexion au serveur!"
});

api.interceptors.request.use(async (config) => {
    const session = await getSession();
    if (session?.user.accessToken)
        config.headers.Authorization = `Bearer ${session?.user.accessToken}`;
    return config;
}, (error) => {
    return Promise.reject(error);
});

api.interceptors.response.use((response) => response,
    async (error) => {
        if (error.response && error.response.status === 401) {
            signOut();
        }
        return Promise.reject(error);
    }
);

const useApi = () => {

    const fetchData = (url: string, config: AxiosRequestConfig, options?: SWRConfiguration) => {
        const { data, error, isLoading } = useSWR(url, async () => {
            const response = await api.get(url, config);
            return response.data;
        }, options);
        return { data, error, isLoading };
    };

    const postData = (url: string, data: any, config: AxiosRequestConfig) => {
        return api.post(url, data, config);
    };

    const patchData = async (url: string, data: any, config: AxiosRequestConfig) => {
        return api.patch(url, data, config);
    };

    const deleteData = async (url: string, config: AxiosRequestConfig) => {
        return api.delete(url, config);
    };

    return { fetchData, postData, patchData, deleteData };
};

export default useApi;