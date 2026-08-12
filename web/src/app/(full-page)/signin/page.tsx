'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { InputText } from 'primereact/inputtext';
import { Button } from 'primereact/button';
import { getCsrfToken, signIn } from 'next-auth/react';
import { useFormik } from 'formik';
import { SigninSchema } from '@/validation-schemas';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { ProgressBar } from 'primereact/progressbar';
import Particles, { initParticlesEngine } from "@tsparticles/react";
import { loadSlim } from "@tsparticles/slim";
import { Container, ISourceOptions } from "@tsparticles/engine";
import Image from 'next/image';
import { useRouter } from 'next/navigation';

export default function Login() {
    const [init, setInit] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState<boolean>(false);
    const [csrfToken, setCsrfToken] = useState<string | null>(null);
    const router = useRouter();

    useEffect(() => {
        getCsrfToken().then(res => {
            setCsrfToken(res);
        })
    }, []);

    useEffect(() => {
        if (error) console.log("Error", error);
    }, [error]);

    const formik = useFormik({
        initialValues: {
            username: '',
            password: ''
        },
        validationSchema: SigninSchema,
        onSubmit: (values) => {
            console.log('values', values);
            handleSubmit(values);
        }
    });

    const handleSubmit = async (data: { username: string, password: string }) => {
        console.log("login data", data);
        setLoading(true);
        try {
            const result = await signIn('credentials', {
                ...data,
                //redirect: false
            });
            console.log("Auth result", result);
            if (result?.error) {
                setLoading(false);
                switch (result.error) {
                    case 'CredentialsSignin':
                        setError('Check your username and/or passsword!');
                        break;
                    default:
                        setError('Something went wrong, retry.');
                        break;
                }
            } else {
                //router.replace('/');
                setLoading(false);
            }
        } catch (error) {
            console.log("Catch error", error);
            setLoading(false);
            setError('Something went wrong, retry.');
        }
    };

    useEffect(() => {
        initParticlesEngine(async (engine) => {
            // you can initiate the tsParticles instance (engine) here, adding custom shapes or presets
            // this loads the tsparticles package bundle, it's the easiest method for getting everything ready
            // starting from v2 you can add only the features you need reducing the bundle size
            //await loadAll(engine);
            //await loadFull(engine);
            await loadSlim(engine);
            //await loadBasic(engine);
        }).then(() => {
            setInit(true);
        });
    }, []);
    /*const particlesLoaded = async (container?: Container): Promise<void> => {
        console.log(container);
    };*/
    const options: ISourceOptions = useMemo(
        () => ({
            background: {
                color: {
                    //value: "#0d47a1",
                    value: "#f7f6f2"
                },
            },
            fpsLimit: 120,
            interactivity: {
                /*events: {
                    onClick: {
                        enable: true,
                        mode: "push",
                    },
                    onHover: {
                        enable: true,
                        mode: "repulse",
                    },
                },*/
                modes: {
                    push: {
                        quantity: 4,
                    },
                    repulse: {
                        distance: 200,
                        duration: 0.4,
                    },
                    slow: {
                        factor: 1,
                        radius: 200
                    }
                }
            },
            particles: {
                color: {
                    //value: "#ffffff",
                    //value: "#edbf61"
                    value: '#0c5dad'
                },
                collisions: {
                    absorb: {
                        speed: 2
                    },
                    bounce: {
                        horizontal: {
                            value: 1
                        },
                        vertical: {
                            value: 1
                        }
                    },
                    enable: true,
                    maxSpeed: 50,
                    mode: "bounce",
                    overlap: {
                        enable: true,
                        retries: 0
                    }
                },
                move: {
                    direction: "none",
                    enable: true,
                    outModes: {
                        default: "bounce",
                    },
                    random: false,
                    speed: 5,
                    straight: false,
                },
                number: {
                    density: {
                        enable: true,
                    },
                    value: 100,
                },
                opacity: {
                    value: 0.5,
                },
                shape: {
                    type: "circle",
                },
                size: {
                    value: { min: 10, max: 20 },
                },
            },
            detectRetina: true,
        }),
        []
    );
    if (!init) return <></>;

    return (
        <div className="h-screen flex flex-column">
            <Particles
                id="tsparticles"
                //particlesLoaded={particlesLoaded}
                options={options}
                className='z-0'
            />
            <div className="align-self-center mt-auto mb-auto z-1" style={{ width: '60vw' }}>
                <div className="text-center z-5 border-1 border-round-md surface-border surface-card shadow-5">
                    <div className='w-full-h-full'>
                        <div className='grid'>
                            <div className="col-7 pr-0">
                                <div className="w-full h-full flex flex-column justify-content-center p-5">
                                    <div>
                                        <img src='/layout/images/logo/logo-blue.png' alt='Logo' style={{ height: '5rem', width: 'auto', marginBottom: 0 }} />
                                        <h4 className='mt-1' style={{ color: '#1e81ce', fontSize: 28 }}>Pooltime</h4>
                                        <div className="text-color-secondary px-6 text-xl">Connectez-vous pour utiliser Pooltime</div>
                                    </div>
                                    <div className="flex flex-column">
                                        <form className="flex flex-column gap-3 mt-6" onSubmit={formik.handleSubmit}>
                                            {csrfToken && <input type="hidden" name="csrfToken" value={csrfToken} />}
                                            <div className="p-inputgroup">
                                                <span className="p-inputgroup-addon">
                                                    <FontAwesomeIcon icon={['fas', 'user']} />
                                                </span>
                                                <InputText id="username" name="username" type="username" placeholder='Username' className='p-inputtext-lg' onChange={formik.handleChange} value={formik.values.username} />
                                            </div>
                                            {formik.submitCount > 0 && formik.errors.username && (
                                                <small id="username-help" className="p-error">
                                                    {formik.errors.username}
                                                </small>
                                            )}
                                            <div className="p-inputgroup">
                                                <span className="p-inputgroup-addon">
                                                    <FontAwesomeIcon icon={['fas', 'key']} />
                                                </span>
                                                <InputText id="password" name="password" type="password" placeholder='Password' className='p-inputtext-lg' onChange={formik.handleChange} value={formik.values.password} />
                                            </div>
                                            {formik.submitCount > 0 && formik.errors.password && (
                                                <small id="username-help" className="p-error">
                                                    {formik.errors.password}
                                                </small>
                                            )}
                                            <p style={{ color: 'red', fontWeight: 'bold' }}> {error && error} </p>
                                            {loading && <ProgressBar mode="indeterminate" style={{ height: '10px' }}></ProgressBar>}
                                            <div>
                                                <Button type="submit" className="w-full" label="CONNEXION" icon="pi pi-sign-in" size='large' disabled={loading} />
                                            </div>
                                            {/*<div>
                                <Button className="w-full text-primary-500" text label="Forgot password?" />
                            </div>*/}
                                        </form>
                                    </div>
                                </div>
                            </div>
                            <div className="col-5 pb-0 pl-0">
                                <Image src={require('/public/layout/images/pool-table.jpg')} alt='Pool tables' width={600} height={400} className='w-full h-full' />
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            <div className="shadow-5 bg-blue-700 z-5 p-3 flex justify-content-between flex-row align-items-center">
                <div className="ml-3 flex">
                    <div>
                        <img className="h-3rem" src="/layout/images/logo/logo2x.png" alt="" />
                    </div>
                </div>
                <div className="mr-3 flex">
                    <span className="p-button-plain text-gray-200">
                        &copy; NetWave Industries 2024. Tous droits réservés.
                    </span>
                </div>
            </div>
        </div>
    );
};
