import {forwardRef,type AnchorHTMLAttributes} from 'react';
export default forwardRef<HTMLAnchorElement,AnchorHTMLAttributes<HTMLAnchorElement>>(function Link(props,ref){
 return <a {...props} ref={ref}/>;
});
