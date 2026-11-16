import {forwardRef,type AnchorHTMLAttributes} from 'react';
export default forwardRef<HTMLAnchorElement,AnchorHTMLAttributes<HTMLAnchorElement>>(function Link({href,...props},ref){
 // Management pages remain hosted by the original ClawNote service.
 const management = href && /^\/(account|settings|tokens|files)(?:[/?#]|$)/.test(href);
 return <a {...props} href={management ? `http://127.0.0.1:32182${href}` : href} ref={ref}/>;
});
